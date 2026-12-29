"""Seed the CloudWatch emulator with one hour of datapoints for every metric of config.yml."""
import datetime
import time

import boto3

METRICS = [
    ("AWS/EC2", "CPUUtilization", {"InstanceId": "i-0fake"}, 12.0),
    ("AWS/RDS", "CPUUtilization", {"DBInstanceIdentifier": "fake-db"}, 20.0),
    ("AWS/RDS", "FreeStorageSpace", {"DBInstanceIdentifier": "fake-db"}, 5e10),
    ("AWS/RDS", "DatabaseConnections", {"DBInstanceIdentifier": "fake-db"}, 7.0),
    ("AWS/ApplicationELB", "UnHealthyHostCount", {"LoadBalancer": "app/fake/1", "TargetGroup": "targetgroup/fake/1"}, 0.0),
    ("AWS/ApplicationELB", "HTTPCode_ELB_5XX_Count", {"LoadBalancer": "app/fake/1"}, 1.0),
    ("AWS/ApplicationELB", "RequestCount", {"LoadBalancer": "app/fake/1"}, 500.0),
    ("AWS/ApplicationELB", "TargetResponseTime", {"LoadBalancer": "app/fake/1"}, 0.05),
    ("AWS/SQS", "ApproximateNumberOfMessagesVisible", {"QueueName": "fake-queue"}, 3.0),
    ("AWS/SQS", "ApproximateAgeOfOldestMessage", {"QueueName": "fake-queue"}, 4.0),
    ("AWS/Lambda", "Errors", {"FunctionName": "fake-function"}, 1.0),
    ("AWS/Lambda", "Invocations", {"FunctionName": "fake-function"}, 100.0),
]

client = boto3.client("cloudwatch")
# The exporter reads the past (delay_seconds, 600 by default): keep seeding so the window never empties.
while True:
    now = datetime.datetime.now(datetime.timezone.utc)
    for namespace, name, dimensions, value in METRICS:
        client.put_metric_data(
            Namespace=namespace,
            MetricData=[
                {
                    "MetricName": name,
                    "Dimensions": [{"Name": k, "Value": v} for k, v in dimensions.items()],
                    "Timestamp": now - datetime.timedelta(minutes=minutes),
                    "Value": value,
                }
                for minutes in range(0, 30)
            ],
        )
    print("seeded", flush=True)
    time.sleep(300)
