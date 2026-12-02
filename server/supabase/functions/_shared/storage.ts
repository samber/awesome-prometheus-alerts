import type { SupabaseClient } from "@supabase/supabase-js";

import type { ObjectStore } from "./share.ts";

/** Writes objects to a Supabase Storage bucket, refusing to overwrite. */
export class SupabaseStore implements ObjectStore {
  constructor(
    private readonly client: SupabaseClient,
    private readonly bucket: string,
    private readonly prefix: string,
  ) {}

  async put(key: string, body: Uint8Array, contentType: string): Promise<void> {
    const fullKey = this.prefix ? `${this.prefix}/${key}` : key;
    const { error } = await this.client.storage.from(this.bucket).upload(fullKey, body, {
      contentType,
      // Upload folders are timestamped; an existing key means a collision, not an update.
      upsert: false,
    });
    if (error) {
      throw new Error(`put ${this.bucket}/${fullKey}: ${error.message}`);
    }
  }
}
