# AWS Well-Architected Framework — Reference for AI Review Agent

## Six Pillars

### 1. Operational Excellence
Run and monitor systems to deliver business value; continually improve processes and procedures.
- **Design Principles:** Perform operations as code, make frequent small reversible changes, refine operations procedures frequently, anticipate failure, learn from all operational failures.
- **Key Questions:** How do you determine your priorities? How do you structure your organization? How do you manage workload and operations events?
- **Common Signals (IaC):** Missing CloudWatch alarms, absent X-Ray tracing, no log group retention, no CI/CD pipeline definition, missing tagging strategy.

### 2. Security
Protect information, systems, and assets while delivering business value through risk assessments and mitigation strategies.
- **Design Principles:** Implement a strong identity foundation, enable traceability, apply security at all layers, automate security best practices, protect data in transit and at rest, keep people away from data, prepare for security events.
- **Key Questions:** How do you securely operate your workload? How do you manage identities? How do you detect and investigate security events?
- **Common Signals (IaC):** Unencrypted S3 buckets, open security groups (0.0.0.0/0), missing IMDSv2, no KMS encryption, IAM policies with wildcard actions, disabled CloudTrail, missing VPC flow logs.

### 3. Reliability
Ensure workloads perform their intended function correctly and consistently; recover from failures to meet demand.
- **Design Principles:** Automatically recover from failure, test recovery procedures, scale horizontally, stop guessing capacity, manage change in automation.
- **Key Questions:** How do you manage service quotas? How does your system adapt to changes in demand? How do you back up data? How do you design for failure isolation?
- **Common Signals (IaC):** Single-AZ deployments, no auto-scaling, missing DLQs on Lambda/SQS, no cross-region replication, no health checks, no backup retention policies.

### 4. Performance Efficiency
Use computing resources efficiently to meet system requirements; maintain efficiency as demand changes and technologies evolve.
- **Design Principles:** Democratize advanced technologies, go global in minutes, use serverless architectures, experiment more often, consider mechanical sympathy.
- **Key Questions:** How do you select compute, storage, database, and networking? How do you take advantage of new releases?
- **Common Signals (IaC):** Oversized instances, no caching layer, missing CDN, compute not using Graviton/ARM64, no connection pooling, missing read replicas.

### 5. Cost Optimization
Run systems to deliver business value at the lowest price point.
- **Design Principles:** Implement cloud financial management, adopt a consumption model, measure overall efficiency, stop spending money on undifferentiated heavy lifting, analyze and attribute expenditure.
- **Key Questions:** How do you govern usage? How do you monitor cost and usage? How do you decommission resources? How do you evaluate new services?
- **Common Signals (IaC):** GP2 volumes instead of GP3, on-demand instead of Savings Plans eligible, oversized instances, no lifecycle policies on S3, CloudFront not using cheapest price class, DynamoDB provisioned without autoscaling.

### 6. Sustainability
Minimize the environmental impacts of running cloud workloads.
- **Design Principles:** Understand your impact, establish sustainability goals, maximize utilization, anticipate and adopt new hardware/software, use managed services, reduce downstream impact.
- **Key Questions:** How do you select Regions? How do you take advantage of user behavior patterns? How do you align to software and architecture patterns?
- **Common Signals (IaC):** x86 compute where Graviton is available, no auto-scaling (idle waste), oversized resources, missing S3 Intelligent-Tiering, no use of Spot/Fargate for batch work.

## Cross-Pillar Interactions
A single misconfiguration often impacts multiple pillars:
- An **unencrypted S3 bucket** is a Security finding, but also a Cost risk (breach → incident response costs) and Operational Excellence gap (missing data classification).
- **Single-AZ RDS** is a Reliability failure, but also Performance (failover latency) and Cost risk (unplanned downtime → revenue loss, typically 10× the cost of multi-AZ).
- **Missing auto-scaling** is Performance and Cost, but also Sustainability (idle resources) and Reliability (capacity exhaustion).

When evaluating findings, always assess the **blast radius** across pillars, not just the primary category.
