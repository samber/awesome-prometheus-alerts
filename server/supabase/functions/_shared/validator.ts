// Structural validation of shared Prometheus rule files.
//
// A file is accepted when every YAML document in it is a Prometheus rule file
// (top-level `groups`) or a PrometheusRule resource (`spec.groups`), with at
// least one alerting or recording rule. Expressions are not parsed: LogQL and
// MetricsQL rules are worth collecting too, and PromQL is checked later, during
// the asynchronous review (promtool check rules).

import { parseAllDocuments } from "yaml";

export type Format = "prometheus" | "prometheus-rule-crd";

export type Issue = {
  /** 1-based index of the YAML document holding the problem. */
  document: number;
  group?: string;
  rule?: string;
  message: string;
};

export type Report = {
  documents: number;
  formats: Format[];
  groups: number;
  alerting_rules: number;
  recording_rules: number;
  issues?: Issue[];
};

export class NotRuleFileError extends Error {
  constructor(reason: string) {
    super(`not a rule file: ${reason}`);
    this.name = "NotRuleFileError";
  }
}

// Caps YAML parser messages, which can echo large values.
const MAX_ISSUE_MESSAGE_BYTES = 512;
// Guards against "billion laughs" alias expansion.
const MAX_ALIAS_COUNT = 100;

/** Returns the report of an accepted file, or throws NotRuleFileError. */
export function validate(content: string): Report {
  const report: Report = {
    documents: 0,
    formats: [],
    groups: 0,
    alerting_rules: 0,
    recording_rules: 0,
  };
  const issues: Issue[] = [];
  const formats = new Set<Format>();

  const documents = parseAllDocuments(content, { prettyErrors: false });
  if (!Array.isArray(documents)) {
    throw new NotRuleFileError("no alerting or recording rule found");
  }

  documents.forEach((document, offset) => {
    const index = offset + 1;
    const [firstError] = document.errors;
    if (firstError) {
      throw new NotRuleFileError(
        `invalid YAML: ${
          truncateBytes(
            firstError.message.split("\n")[0] ?? "",
            MAX_ISSUE_MESSAGE_BYTES,
          )
        }`,
      );
    }

    let value: unknown;
    try {
      value = document.toJS({ maxAliasCount: MAX_ALIAS_COUNT });
    } catch (error) {
      throw new NotRuleFileError(
        `invalid YAML: ${truncateBytes((error as Error).message, MAX_ISSUE_MESSAGE_BYTES)}`,
      );
    }
    if (value === null || value === undefined) {
      return;
    }

    report.documents++;
    const { format, groups } = locateGroups(value, index);
    formats.add(format);
    inspectGroups(index, groups, report, issues);
  });

  if (report.alerting_rules + report.recording_rules === 0) {
    throw new NotRuleFileError("no alerting or recording rule found");
  }

  report.formats = (["prometheus", "prometheus-rule-crd"] as const).filter((
    format,
  ) => formats.has(format));
  if (issues.length > 0) {
    report.issues = issues;
  }
  return report;
}

function locateGroups(
  value: unknown,
  index: number,
): { format: Format; groups: unknown[] } {
  if (!isRecord(value)) {
    throw new NotRuleFileError(
      `document ${index}: top-level value is not a mapping`,
    );
  }

  let format: Format = "prometheus";
  let container: Record<string, unknown> = value;
  if (value.kind !== undefined) {
    if (value.kind !== "PrometheusRule") {
      throw new NotRuleFileError(
        `document ${index}: unsupported kind ${
          JSON.stringify(
            truncateBytes(String(value.kind), MAX_ISSUE_MESSAGE_BYTES),
          )
        }`,
      );
    }
    if (!isRecord(value.spec)) {
      throw new NotRuleFileError(
        `document ${index}: PrometheusRule has no spec mapping`,
      );
    }
    format = "prometheus-rule-crd";
    container = value.spec;
  }

  if (!("groups" in container)) {
    throw new NotRuleFileError(`document ${index}: no groups key`);
  }
  if (!Array.isArray(container.groups)) {
    throw new NotRuleFileError(`document ${index}: groups is not a list`);
  }
  return { format, groups: container.groups };
}

function inspectGroups(
  document: number,
  groups: unknown[],
  report: Report,
  issues: Issue[],
): void {
  for (const group of groups) {
    if (
      !isRecord(group) ||
      (group.rules !== undefined && group.rules !== null &&
        !Array.isArray(group.rules))
    ) {
      throw new NotRuleFileError(`document ${document}: malformed groups`);
    }

    report.groups++;
    const groupName = asString(group.name);
    if (groupName.trim() === "") {
      issues.push({ document, message: "group has no name" });
    }

    for (const rule of (group.rules ?? []) as unknown[]) {
      if (!isRecord(rule)) {
        throw new NotRuleFileError(`document ${document}: malformed groups`);
      }
      const alert = asString(rule.alert);
      const record = asString(rule.record);
      const issue = (ruleName: string, message: string): Issue => ({
        document,
        ...(groupName ? { group: groupName } : {}),
        ...(ruleName ? { rule: ruleName } : {}),
        message,
      });

      if (alert && record) {
        issues.push(issue(alert, "rule has both alert and record"));
        continue;
      }
      if (!alert && !record) {
        issues.push(issue("", "rule has neither alert nor record"));
        continue;
      }
      if (alert) {
        report.alerting_rules++;
      } else {
        report.recording_rules++;
      }
      if (asString(rule.expr).trim() === "") {
        issues.push(issue(alert || record, "rule has no expr"));
      }
    }
  }
}

function asString(value: unknown): string {
  if (value === undefined || value === null) {
    return "";
  }
  return typeof value === "string" ? value : String(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Truncates to at most maxBytes of UTF-8, never splitting a character. */
export function truncateBytes(value: string, maxBytes: number): string {
  const bytes = encoder.encode(value);
  if (bytes.length <= maxBytes) {
    return value;
  }
  let end = maxBytes;
  // Back off while the cut would land on a UTF-8 continuation byte (10xxxxxx).
  while (end > 0 && ((bytes[end] ?? 0) & 0xc0) === 0x80) {
    end--;
  }
  return decoder.decode(bytes.subarray(0, end));
}
