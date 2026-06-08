import { db, pool } from "./index";
import {
  certificationsTable,
  questionsTable,
  questionOptionsTable,
  learningSourcesTable,
  contentChunksTable,
  examSessionsTable,
  examAnswersTable,
  aiConversationsTable,
  aiMessagesTable,
  recommendationsTable,
  aiTopicSummariesTable,
  learningPlansTable,
  learningPlanItemsTable,
  progressSnapshotsTable,
  learningInsightsTable,
  codingChallengesTable,
  codingSubmissionsTable,
  labSimulationsTable,
  labAttemptsTable,
} from "./schema";
import { CODING_CHALLENGES, LABS } from "./seedLivePractice";

type Difficulty = "Easy" | "Medium" | "Hard";

interface SeedQuestion {
  topic: string;
  difficulty: Difficulty;
  type?: "multiple_choice" | "multi_select";
  prompt: string;
  options: string[];
  correct: number[];
  explanation: string;
}

interface SeedCert {
  slug: string;
  provider: string;
  code: string;
  title: string;
  description: string;
  level: string;
  topics: string[];
  examDurationMinutes: number;
  passingScore: number;
  accentColor: string;
  sourceName: string;
  questions: SeedQuestion[];
  content: { topic: string; title: string; text: string }[];
}

function mc(
  topic: string,
  difficulty: Difficulty,
  prompt: string,
  options: string[],
  correctIndex: number,
  explanation: string,
): SeedQuestion {
  return { topic, difficulty, prompt, options, correct: [correctIndex], explanation };
}

function ms(
  topic: string,
  difficulty: Difficulty,
  prompt: string,
  options: string[],
  correct: number[],
  explanation: string,
): SeedQuestion {
  return {
    topic,
    difficulty,
    type: "multi_select",
    prompt,
    options,
    correct,
    explanation,
  };
}

const az900: SeedCert = {
  slug: "az-900",
  provider: "Microsoft",
  code: "AZ-900",
  title: "Azure Fundamentals",
  description:
    "Validate foundational knowledge of cloud concepts and core Microsoft Azure services, pricing, governance, and security.",
  level: "Fundamentals",
  topics: ["Cloud Concepts", "Core Azure Services", "Security & Governance", "Pricing & SLAs"],
  examDurationMinutes: 60,
  passingScore: 70,
  accentColor: "#0078D4",
  sourceName: "Microsoft Learn",
  questions: [
    mc("Cloud Concepts", "Easy", "Which cloud model lets you pay only for the resources you actually consume?", ["Capital expenditure", "Consumption-based pricing", "Fixed licensing", "Perpetual licensing"], 1, "Consumption-based pricing (OpEx) charges only for resources used, a core benefit of cloud."),
    mc("Cloud Concepts", "Easy", "What does high availability primarily protect against?", ["Data breaches", "Service downtime", "Cost overruns", "Slow code"], 1, "High availability minimizes downtime by keeping services accessible despite failures."),
    mc("Cloud Concepts", "Medium", "Which cloud deployment model combines on-premises infrastructure with public cloud?", ["Public cloud", "Private cloud", "Hybrid cloud", "Community cloud"], 2, "A hybrid cloud connects on-premises (private) resources with public cloud services."),
    mc("Cloud Concepts", "Medium", "Elasticity in the cloud refers to the ability to:", ["Permanently increase capacity", "Automatically scale resources to match demand", "Reduce security risk", "Eliminate all costs"], 1, "Elasticity automatically scales resources up or down to match changing demand."),
    mc("Cloud Concepts", "Easy", "Which is a benefit of moving from CapEx to OpEx in the cloud?", ["Large upfront hardware purchases", "Paying as you go", "Owning physical datacenters", "Fixed annual contracts only"], 1, "Cloud shifts spending to operational expenses billed as you consume services."),
    mc("Core Azure Services", "Easy", "Which Azure service provides scalable object storage for unstructured data?", ["Azure SQL Database", "Azure Blob Storage", "Azure Virtual Machines", "Azure Functions"], 1, "Azure Blob Storage stores massive amounts of unstructured object data."),
    mc("Core Azure Services", "Medium", "Which service runs event-driven code without managing servers?", ["Azure Functions", "Azure VM Scale Sets", "Azure Batch", "Azure Disk Storage"], 0, "Azure Functions is a serverless compute service that runs code on triggers."),
    mc("Core Azure Services", "Medium", "What is the smallest deployment unit in Azure that groups related resources?", ["Subscription", "Management group", "Resource group", "Region"], 2, "A resource group is a logical container for related Azure resources."),
    mc("Core Azure Services", "Hard", "Which Azure service provides a managed Kubernetes environment?", ["Azure Container Instances", "Azure Kubernetes Service", "Azure App Service", "Azure Service Fabric"], 1, "Azure Kubernetes Service (AKS) provides managed Kubernetes orchestration."),
    mc("Core Azure Services", "Easy", "Azure Virtual Network (VNet) primarily enables:", ["Object storage", "Private network communication between resources", "Serverless compute", "AI model training"], 1, "A VNet enables secure private communication between Azure resources."),
    ms("Core Azure Services", "Medium", "Which of the following are Platform-as-a-Service (PaaS) offerings? (Select two)", ["Azure App Service", "Azure Virtual Machines", "Azure SQL Database", "Azure physical servers"], [0, 2], "App Service and Azure SQL Database are PaaS; VMs are IaaS."),
    mc("Security & Governance", "Easy", "Which service is Azure's cloud-based identity and access management solution?", ["Azure Monitor", "Microsoft Entra ID", "Azure Policy", "Azure Blueprints"], 1, "Microsoft Entra ID (formerly Azure AD) handles identity and access management."),
    mc("Security & Governance", "Medium", "What does Azure Policy help you enforce?", ["Network speed", "Organizational standards and compliance", "Code quality", "VM pricing"], 1, "Azure Policy enforces rules and standards across resources for compliance."),
    mc("Security & Governance", "Medium", "Multi-factor authentication improves security by requiring:", ["A longer password", "Two or more verification methods", "A VPN", "Encryption at rest"], 1, "MFA requires multiple verification factors, reducing credential-based attacks."),
    mc("Security & Governance", "Hard", "Which Azure feature provides centralized security posture management and recommendations?", ["Microsoft Defender for Cloud", "Azure Advisor", "Azure Monitor", "Azure Cost Management"], 0, "Microsoft Defender for Cloud assesses security posture and gives recommendations."),
    mc("Security & Governance", "Easy", "Role-based access control (RBAC) is used to:", ["Encrypt data", "Grant least-privilege permissions", "Scale resources", "Monitor logs"], 1, "RBAC grants users only the permissions they need (least privilege)."),
    mc("Pricing & SLAs", "Easy", "Which tool estimates the cost of Azure services before deployment?", ["Azure Advisor", "Azure Pricing Calculator", "Azure Monitor", "Azure Policy"], 1, "The Azure Pricing Calculator estimates costs prior to deployment."),
    mc("Pricing & SLAs", "Medium", "A Service Level Agreement (SLA) defines:", ["The price of a VM", "The guaranteed uptime and performance commitments", "The number of regions", "Storage encryption type"], 1, "An SLA states the provider's commitments for uptime and performance."),
    mc("Pricing & SLAs", "Medium", "Which factor does NOT typically affect Azure cost?", ["Resource type", "Region", "Bandwidth", "The color of the portal theme"], 3, "Cost depends on resource type, region, and usage — not UI theme."),
    mc("Pricing & SLAs", "Hard", "Azure Reservations help reduce costs by:", ["Paying hourly", "Committing to one or three year usage", "Disabling resources", "Using spot pricing only"], 1, "Reservations offer discounts for one- or three-year commitments."),
    mc("Pricing & SLAs", "Easy", "Which Azure tool gives proactive best-practice recommendations across cost, security, and performance?", ["Azure Advisor", "Azure Blueprints", "Azure Lighthouse", "Azure Arc"], 0, "Azure Advisor analyzes resources and recommends improvements."),
  ],
  content: [
    { topic: "Cloud Concepts", title: "Shared Responsibility Model", text: "In cloud computing the responsibility for security is shared between provider and customer. The provider secures the physical datacenter and infrastructure, while the customer is responsible for data, identities, and access management. The split shifts depending on whether you use IaaS, PaaS, or SaaS." },
    { topic: "Core Azure Services", title: "Compute Options in Azure", text: "Azure offers several compute models: Virtual Machines for full control (IaaS), App Service for managed web apps (PaaS), Azure Functions for serverless event-driven code, and Azure Kubernetes Service for container orchestration." },
    { topic: "Security & Governance", title: "Governance with Management Groups", text: "Management groups let you organize subscriptions into a hierarchy for unified policy and access management. Azure Policy and RBAC applied at a management group cascade down to all contained subscriptions and resources." },
    { topic: "Pricing & SLAs", title: "Total Cost of Ownership", text: "The TCO calculator compares the cost of running workloads on-premises versus in Azure, accounting for hardware, electricity, and labor. Composite SLAs combine the SLAs of dependent services to estimate overall availability." },
  ],
};

const ai900: SeedCert = {
  slug: "ai-900",
  provider: "Microsoft",
  code: "AI-900",
  title: "Azure AI Fundamentals",
  description:
    "Demonstrate foundational knowledge of machine learning and AI concepts and related Microsoft Azure services.",
  level: "Fundamentals",
  topics: ["AI Workloads", "Machine Learning", "Computer Vision", "Natural Language Processing"],
  examDurationMinutes: 60,
  passingScore: 70,
  accentColor: "#8661C5",
  sourceName: "Microsoft Learn",
  questions: [
    mc("AI Workloads", "Easy", "Which principle of responsible AI focuses on treating all people fairly?", ["Reliability", "Fairness", "Transparency", "Privacy"], 1, "Fairness ensures AI systems treat all people equitably without bias."),
    mc("AI Workloads", "Medium", "An AI system that explains how it reached a decision supports which responsible AI principle?", ["Inclusiveness", "Transparency", "Safety", "Scalability"], 1, "Transparency means users can understand how and why a system behaves."),
    mc("AI Workloads", "Easy", "Which workload identifies objects within an image?", ["Natural language processing", "Computer vision", "Anomaly detection", "Forecasting"], 1, "Computer vision processes and interprets visual information like images."),
    mc("AI Workloads", "Medium", "Anomaly detection is best described as:", ["Translating text", "Identifying unusual patterns in data", "Generating images", "Classifying sentiment"], 1, "Anomaly detection flags data points that deviate from expected patterns."),
    mc("AI Workloads", "Hard", "Which responsible AI principle ensures systems empower everyone, including people with disabilities?", ["Inclusiveness", "Accountability", "Privacy and security", "Reliability and safety"], 0, "Inclusiveness ensures AI benefits people of all abilities and backgrounds."),
    mc("Machine Learning", "Easy", "Which ML type uses labeled data to predict outcomes?", ["Unsupervised learning", "Supervised learning", "Reinforcement learning", "Clustering"], 1, "Supervised learning trains on labeled examples to make predictions."),
    mc("Machine Learning", "Medium", "Clustering is an example of which learning type?", ["Supervised", "Unsupervised", "Reinforcement", "Regression"], 1, "Clustering groups unlabeled data, a form of unsupervised learning."),
    mc("Machine Learning", "Medium", "Which task predicts a continuous numeric value?", ["Classification", "Regression", "Clustering", "Tokenization"], 1, "Regression predicts continuous numeric values like price or temperature."),
    mc("Machine Learning", "Hard", "In Azure Machine Learning, what does automated ML (AutoML) do?", ["Manually tunes models", "Tries multiple algorithms and hyperparameters automatically", "Only cleans data", "Hosts websites"], 1, "AutoML automatically tests algorithms and hyperparameters to find the best model."),
    ms("Machine Learning", "Medium", "Which are common steps in a machine learning workflow? (Select two)", ["Data preparation", "Model training", "DNS configuration", "Domain registration"], [0, 1], "Preparing data and training models are core ML workflow steps."),
    mc("Computer Vision", "Easy", "Which Azure service reads printed and handwritten text from images?", ["Azure OCR / Read API", "Azure Translator", "Azure Bot Service", "Azure Monitor"], 0, "The Read (OCR) capability extracts printed and handwritten text from images."),
    mc("Computer Vision", "Medium", "Facial detection differs from facial recognition because detection:", ["Identifies who a person is", "Only locates faces in an image", "Translates text", "Generates speech"], 1, "Detection locates faces; recognition identifies specific individuals."),
    mc("Computer Vision", "Hard", "Which service lets you train a custom image classifier with your own labeled images?", ["Custom Vision", "Translator", "Language Studio", "Speech Service"], 0, "Custom Vision trains image classification and object detection models on your data."),
    mc("Computer Vision", "Easy", "Object detection returns which additional information beyond classification?", ["Sentiment", "Bounding box coordinates", "Language", "Audio"], 1, "Object detection returns the location (bounding box) of each detected object."),
    mc("Natural Language Processing", "Easy", "Sentiment analysis determines the:", ["Language of text", "Emotional tone of text", "Length of text", "Font of text"], 1, "Sentiment analysis evaluates whether text is positive, negative, or neutral."),
    mc("Natural Language Processing", "Medium", "Which service converts spoken audio into text?", ["Text-to-speech", "Speech-to-text", "Translator", "Key phrase extraction"], 1, "Speech-to-text transcribes spoken audio into written text."),
    mc("Natural Language Processing", "Medium", "Key phrase extraction is used to:", ["Detect faces", "Identify main points in text", "Generate images", "Forecast sales"], 1, "Key phrase extraction surfaces the main concepts in a body of text."),
    mc("Natural Language Processing", "Hard", "Which Azure service understands user intent in a conversational app?", ["Conversational Language Understanding (CLU)", "Computer Vision", "Anomaly Detector", "Form Recognizer"], 0, "CLU interprets user intent and entities for conversational applications."),
    mc("Natural Language Processing", "Easy", "Translator service primarily provides:", ["Image classification", "Text translation between languages", "Anomaly detection", "Speech synthesis"], 1, "Azure Translator translates text across many languages."),
    mc("AI Workloads", "Medium", "Generative AI models are designed to:", ["Only classify data", "Create new content such as text or images", "Encrypt data", "Monitor networks"], 1, "Generative AI produces new content like text, images, or code."),
  ],
  content: [
    { topic: "Machine Learning", title: "Supervised vs Unsupervised Learning", text: "Supervised learning uses labeled datasets to train models for classification or regression. Unsupervised learning finds structure in unlabeled data, for example clustering similar items together. Choosing the right approach depends on whether labeled outcomes are available." },
    { topic: "Computer Vision", title: "Azure AI Vision Capabilities", text: "Azure AI Vision provides image analysis, optical character recognition (OCR) through the Read API, spatial analysis, and face detection. Custom Vision allows training tailored classification and object detection models." },
    { topic: "Natural Language Processing", title: "Language Understanding", text: "Azure AI Language offers sentiment analysis, key phrase extraction, named entity recognition, and conversational language understanding. These help applications interpret and act on human language." },
    { topic: "AI Workloads", title: "Responsible AI Principles", text: "Microsoft defines six responsible AI principles: fairness, reliability and safety, privacy and security, inclusiveness, transparency, and accountability. They guide ethical design and deployment of AI systems." },
  ],
};

const clfc02: SeedCert = {
  slug: "aws-clf-c02",
  provider: "AWS",
  code: "CLF-C02",
  title: "AWS Certified Cloud Practitioner",
  description:
    "Build foundational understanding of AWS Cloud concepts, services, security, architecture, pricing, and support.",
  level: "Fundamentals",
  topics: ["Cloud Concepts", "Security & Compliance", "Core Services", "Billing & Pricing"],
  examDurationMinutes: 90,
  passingScore: 70,
  accentColor: "#FF9900",
  sourceName: "AWS Skill Builder",
  questions: [
    mc("Cloud Concepts", "Easy", "Which AWS value proposition lets you replace upfront capital expense with variable expense?", ["Economies of scale", "Pay-as-you-go pricing", "Global reach", "Elastic load balancing"], 1, "Pay-as-you-go replaces large upfront costs with variable consumption-based expense."),
    mc("Cloud Concepts", "Medium", "What is an AWS Availability Zone?", ["A billing boundary", "One or more discrete data centers within a Region", "A CDN edge", "A storage class"], 1, "An Availability Zone is one or more isolated data centers within a Region."),
    mc("Cloud Concepts", "Medium", "The AWS Well-Architected Framework includes which pillar focused on running systems efficiently?", ["Performance Efficiency", "Marketing", "Localization", "Branding"], 0, "Performance Efficiency is one of the six Well-Architected pillars."),
    mc("Cloud Concepts", "Easy", "Which benefit describes AWS's ability to deploy globally in minutes?", ["Agility and global reach", "Manual provisioning", "Fixed capacity", "On-premises hosting"], 0, "AWS lets you deploy to Regions worldwide quickly, enabling global reach."),
    mc("Cloud Concepts", "Hard", "Which design principle improves reliability by reducing manual intervention?", ["Automate everything", "Tight coupling", "Single points of failure", "Manual scaling"], 0, "Automation reduces human error and improves reliability."),
    mc("Core Services", "Easy", "Which AWS service provides resizable virtual servers?", ["Amazon S3", "Amazon EC2", "Amazon RDS", "Amazon VPC"], 1, "Amazon EC2 provides resizable virtual machine compute capacity."),
    mc("Core Services", "Easy", "Which service offers durable object storage?", ["Amazon EBS", "Amazon S3", "Amazon EC2", "AWS Lambda"], 1, "Amazon S3 provides highly durable object storage."),
    mc("Core Services", "Medium", "AWS Lambda is best described as:", ["A relational database", "A serverless compute service", "A CDN", "A load balancer"], 1, "AWS Lambda runs code without provisioning servers (serverless)."),
    mc("Core Services", "Medium", "Which service is a managed relational database?", ["Amazon DynamoDB", "Amazon RDS", "Amazon S3", "Amazon SQS"], 1, "Amazon RDS is a managed relational database service."),
    mc("Core Services", "Hard", "Amazon DynamoDB is what type of database?", ["Relational", "NoSQL key-value", "Graph", "Time-series only"], 1, "DynamoDB is a fully managed NoSQL key-value and document database."),
    ms("Core Services", "Medium", "Which services can be used to distribute content with low latency? (Select two)", ["Amazon CloudFront", "Amazon S3 Transfer Acceleration", "Amazon SNS", "AWS IAM"], [0, 1], "CloudFront (CDN) and S3 Transfer Acceleration reduce content delivery latency."),
    mc("Security & Compliance", "Easy", "Under the AWS Shared Responsibility Model, AWS is responsible for:", ["Security in the cloud", "Security of the cloud", "Customer data classification", "IAM user passwords"], 1, "AWS secures the underlying cloud infrastructure (security 'of' the cloud)."),
    mc("Security & Compliance", "Medium", "Which service manages users, groups, and permissions?", ["AWS IAM", "Amazon EC2", "AWS Shield", "Amazon S3"], 0, "AWS IAM controls authentication and authorization for AWS resources."),
    mc("Security & Compliance", "Medium", "AWS Shield primarily protects against:", ["SQL injection", "DDoS attacks", "Data corruption", "Cost overruns"], 1, "AWS Shield provides protection against DDoS attacks."),
    mc("Security & Compliance", "Hard", "Which service centrally manages encryption keys?", ["AWS KMS", "Amazon Macie", "AWS Config", "Amazon Inspector"], 0, "AWS Key Management Service (KMS) creates and controls encryption keys."),
    mc("Security & Compliance", "Easy", "Enabling MFA on the root account is a:", ["Cost optimization", "Security best practice", "Performance tweak", "Networking change"], 1, "Enabling MFA on root is a fundamental security best practice."),
    mc("Billing & Pricing", "Easy", "Which tool helps visualize and manage AWS spending over time?", ["AWS Cost Explorer", "Amazon EC2", "AWS Lambda", "Amazon VPC"], 0, "AWS Cost Explorer visualizes and analyzes spending trends."),
    mc("Billing & Pricing", "Medium", "Which purchasing option offers the largest discount for steady-state usage?", ["On-Demand", "Reserved Instances / Savings Plans", "Spot only", "Dedicated Hosts"], 1, "Reserved Instances and Savings Plans discount steady-state usage via commitments."),
    mc("Billing & Pricing", "Medium", "AWS Free Tier allows you to:", ["Use all services free forever", "Explore certain services within limits at no cost", "Avoid all billing", "Get unlimited EC2"], 1, "The Free Tier offers limited free usage of select services to explore AWS."),
    mc("Billing & Pricing", "Hard", "Which support plan provides a Technical Account Manager (TAM)?", ["Basic", "Developer", "Business", "Enterprise"], 3, "The Enterprise Support plan includes a dedicated Technical Account Manager."),
  ],
  content: [
    { topic: "Cloud Concepts", title: "AWS Global Infrastructure", text: "AWS organizes its infrastructure into Regions, each containing multiple isolated Availability Zones. Edge locations run CloudFront for low-latency content delivery. Designing across multiple AZs improves availability and fault tolerance." },
    { topic: "Core Services", title: "Compute and Storage Basics", text: "Amazon EC2 provides virtual servers, AWS Lambda runs serverless functions, and Amazon ECS/EKS handle containers. For storage, S3 offers object storage, EBS provides block volumes for EC2, and EFS gives shared file storage." },
    { topic: "Security & Compliance", title: "Shared Responsibility Model", text: "AWS is responsible for security OF the cloud (hardware, networking, facilities), while customers are responsible for security IN the cloud (data, IAM, OS patching for IaaS). Understanding this boundary is essential." },
    { topic: "Billing & Pricing", title: "Cost Management Tools", text: "AWS provides Cost Explorer for analysis, Budgets for alerts, and the Pricing Calculator for estimates. Savings Plans and Reserved Instances reduce costs for predictable workloads, while Spot Instances offer deep discounts for flexible workloads." },
  ],
};

const saac03: SeedCert = {
  slug: "aws-saa-c03",
  provider: "AWS",
  code: "SAA-C03",
  title: "AWS Solutions Architect Associate",
  description:
    "Design resilient, high-performing, secure, and cost-optimized architectures on AWS.",
  level: "Associate",
  topics: ["Resilient Architecture", "High-Performing Architecture", "Secure Architecture", "Cost-Optimized Architecture"],
  examDurationMinutes: 130,
  passingScore: 72,
  accentColor: "#EC7211",
  sourceName: "AWS Skill Builder",
  questions: [
    mc("Resilient Architecture", "Medium", "To decouple application components, which AWS service is most appropriate?", ["Amazon SQS", "Amazon EC2", "Amazon EBS", "AWS IAM"], 0, "Amazon SQS decouples components through asynchronous message queues."),
    mc("Resilient Architecture", "Hard", "Which design provides the highest availability for a web tier?", ["Single EC2 instance", "Auto Scaling group across multiple AZs behind an ELB", "One large instance", "On-premises server"], 1, "An Auto Scaling group across multiple AZs behind a load balancer maximizes availability."),
    mc("Resilient Architecture", "Medium", "Which storage is best for a shared file system across many Linux EC2 instances?", ["Amazon EBS", "Amazon EFS", "Instance store", "Amazon S3 Glacier"], 1, "Amazon EFS provides a shared, elastic NFS file system for multiple instances."),
    mc("Resilient Architecture", "Hard", "To achieve cross-region disaster recovery for an RDS database, you would use:", ["Multi-AZ only", "Cross-Region read replicas", "Instance store", "Local snapshots only"], 1, "Cross-Region read replicas replicate data to another region for DR."),
    mc("Resilient Architecture", "Medium", "Multi-AZ RDS deployments primarily provide:", ["Read scaling", "Synchronous standby for failover", "Lower cost", "Global tables"], 1, "Multi-AZ keeps a synchronous standby in another AZ for automatic failover."),
    mc("High-Performing Architecture", "Medium", "Which service caches database query results to reduce latency?", ["Amazon ElastiCache", "Amazon S3", "AWS IAM", "Amazon SNS"], 0, "ElastiCache (Redis/Memcached) caches frequently accessed data to lower latency."),
    mc("High-Performing Architecture", "Hard", "To improve global read performance for DynamoDB, use:", ["DynamoDB Global Tables", "A single-region table", "EBS volumes", "S3 lifecycle"], 0, "Global Tables replicate DynamoDB data across regions for low-latency reads."),
    mc("High-Performing Architecture", "Medium", "Which service delivers content from edge locations to reduce latency?", ["Amazon CloudFront", "Amazon EBS", "AWS Config", "Amazon SQS"], 0, "CloudFront caches content at edge locations close to users."),
    mc("High-Performing Architecture", "Medium", "For unpredictable, spiky compute workloads, which is most cost-effective and scalable?", ["A fixed fleet of large EC2 instances", "AWS Lambda or Auto Scaling", "On-premises servers", "A single Reserved Instance"], 1, "Serverless or Auto Scaling matches capacity to spiky demand efficiently."),
    ms("High-Performing Architecture", "Hard", "Which actions improve read scalability of a relational database? (Select two)", ["Add read replicas", "Use ElastiCache for caching", "Disable backups", "Use a smaller instance"], [0, 1], "Read replicas and caching offload read traffic from the primary database."),
    mc("Secure Architecture", "Medium", "Which lets EC2 instances access S3 without storing credentials?", ["IAM role for EC2", "Hardcoded keys", "Root credentials", "Access keys in code"], 0, "An IAM role provides temporary credentials to EC2 without embedding secrets."),
    mc("Secure Architecture", "Hard", "To restrict inbound traffic to a subnet at the network level, use:", ["Security groups only", "Network ACLs", "IAM policies", "Route tables"], 1, "Network ACLs are stateless rules controlling subnet-level traffic."),
    mc("Secure Architecture", "Medium", "Security groups in a VPC are:", ["Stateless", "Stateful", "Applied to subnets", "Used for billing"], 1, "Security groups are stateful firewalls attached to instances."),
    mc("Secure Architecture", "Medium", "To store database credentials securely with rotation, use:", ["AWS Secrets Manager", "Plain text file", "Environment variable in code repo", "S3 public bucket"], 0, "AWS Secrets Manager securely stores and rotates secrets like DB credentials."),
    mc("Secure Architecture", "Hard", "A private subnet instance needs outbound internet for updates without inbound access. Use:", ["Internet Gateway directly", "NAT Gateway", "VPC peering", "Direct Connect"], 1, "A NAT Gateway allows outbound internet access while blocking inbound connections."),
    mc("Cost-Optimized Architecture", "Medium", "Which S3 storage class is cheapest for rarely accessed archival data?", ["S3 Standard", "S3 Glacier Deep Archive", "S3 Standard-IA", "S3 One Zone-IA"], 1, "S3 Glacier Deep Archive is the lowest-cost class for long-term archival."),
    mc("Cost-Optimized Architecture", "Hard", "Which compute purchase option suits fault-tolerant, interruptible batch jobs at lowest cost?", ["On-Demand", "Spot Instances", "Reserved Instances", "Dedicated Hosts"], 1, "Spot Instances offer the deepest discounts for interruption-tolerant workloads."),
    mc("Cost-Optimized Architecture", "Medium", "Which feature automatically moves S3 objects to cheaper tiers based on access patterns?", ["S3 Intelligent-Tiering", "S3 Versioning", "S3 Replication", "S3 Transfer Acceleration"], 0, "S3 Intelligent-Tiering automatically optimizes storage cost based on access."),
    mc("Cost-Optimized Architecture", "Medium", "To reduce data transfer costs for global users while improving performance, use:", ["CloudFront", "Larger EC2", "More EBS volumes", "Cross-region replication only"], 0, "CloudFront caches at edges, reducing origin data transfer and improving speed."),
    mc("Cost-Optimized Architecture", "Hard", "Savings Plans differ from Reserved Instances by offering:", ["No discount", "Flexibility across instance families and regions", "Only 1-year terms", "Storage discounts"], 1, "Savings Plans provide flexible compute discounts across families and regions."),
  ],
  content: [
    { topic: "Resilient Architecture", title: "Designing for High Availability", text: "Distribute workloads across multiple Availability Zones using Auto Scaling groups and Elastic Load Balancing. Use Multi-AZ RDS for database failover and decouple components with SQS or SNS to limit the blast radius of failures." },
    { topic: "Secure Architecture", title: "Defense in Depth on AWS", text: "Layer security with IAM roles for least privilege, security groups and network ACLs for network control, KMS for encryption, and Secrets Manager for credential rotation. Place sensitive resources in private subnets with NAT Gateways for outbound access." },
    { topic: "Cost-Optimized Architecture", title: "Choosing the Right Storage Class", text: "Match S3 storage classes to access patterns: Standard for frequent access, Standard-IA for infrequent, Intelligent-Tiering for unknown patterns, and Glacier classes for archival. This minimizes cost without sacrificing durability." },
    { topic: "High-Performing Architecture", title: "Caching and Content Delivery", text: "Improve performance using ElastiCache for in-memory caching, CloudFront for edge content delivery, and read replicas for database read scaling. Serverless services like Lambda scale automatically with demand." },
  ],
};

const gcdl: SeedCert = {
  slug: "gcp-digital-leader",
  provider: "Google Cloud",
  code: "CDL",
  title: "Cloud Digital Leader",
  description:
    "Understand the capabilities of Google Cloud core products and services and how they benefit organizations.",
  level: "Fundamentals",
  topics: ["Digital Transformation", "Infrastructure & Application Modernization", "Data & AI", "Security & Operations"],
  examDurationMinutes: 90,
  passingScore: 70,
  accentColor: "#4285F4",
  sourceName: "Google Cloud Skills Boost",
  questions: [
    mc("Digital Transformation", "Easy", "Digital transformation in the cloud primarily helps organizations to:", ["Increase hardware purchases", "Innovate and respond to change faster", "Avoid all software", "Reduce internet usage"], 1, "Cloud-driven digital transformation accelerates innovation and adaptability."),
    mc("Digital Transformation", "Medium", "Which Google Cloud benefit refers to paying only for resources used?", ["Capital expense", "Consumption-based pricing", "Perpetual licensing", "Fixed contracts"], 1, "Google Cloud uses consumption-based pricing, billing for actual usage."),
    mc("Digital Transformation", "Medium", "Total cost of ownership (TCO) analysis helps an organization to:", ["Ignore costs", "Compare on-premises vs cloud costs", "Increase headcount", "Buy more servers"], 1, "TCO compares the full cost of on-premises versus cloud solutions."),
    mc("Digital Transformation", "Easy", "Which is a key driver for moving to the cloud?", ["Slower deployments", "Scalability and agility", "More physical maintenance", "Higher upfront costs"], 1, "Scalability and agility are primary drivers of cloud adoption."),
    mc("Infrastructure & Application Modernization", "Easy", "Which Google Cloud service provides virtual machines?", ["Compute Engine", "BigQuery", "Cloud Storage", "Pub/Sub"], 0, "Compute Engine provides scalable virtual machine instances."),
    mc("Infrastructure & Application Modernization", "Medium", "Which service runs containers in a fully managed Kubernetes environment?", ["Google Kubernetes Engine", "Cloud Functions", "Cloud SQL", "Cloud CDN"], 0, "Google Kubernetes Engine (GKE) manages containerized workloads with Kubernetes."),
    mc("Infrastructure & Application Modernization", "Medium", "Cloud Run is best described as:", ["A relational database", "A serverless platform for containers", "A monitoring tool", "A VPN service"], 1, "Cloud Run runs stateless containers in a fully managed serverless environment."),
    mc("Infrastructure & Application Modernization", "Hard", "Which modernization approach repackages an app into containers without rewriting it?", ["Rip and replace", "Lift and shift to containers (replatform)", "Retire", "Refactor fully"], 1, "Replatforming containerizes an app with minimal code changes."),
    mc("Infrastructure & Application Modernization", "Easy", "Which service provides object storage on Google Cloud?", ["Cloud Storage", "Compute Engine", "BigQuery", "Cloud DNS"], 0, "Cloud Storage offers scalable and durable object storage."),
    ms("Infrastructure & Application Modernization", "Medium", "Which are serverless compute options on Google Cloud? (Select two)", ["Cloud Functions", "Cloud Run", "Compute Engine", "Persistent Disk"], [0, 1], "Cloud Functions and Cloud Run are serverless; Compute Engine is IaaS."),
    mc("Data & AI", "Easy", "Which fully managed service analyzes large datasets with SQL?", ["BigQuery", "Cloud Storage", "Compute Engine", "Cloud DNS"], 0, "BigQuery is a serverless data warehouse for fast SQL analytics at scale."),
    mc("Data & AI", "Medium", "Which Google Cloud service provides pre-trained vision and language AI APIs?", ["Cloud AI / ML APIs", "Cloud VPN", "Cloud Router", "Cloud Armor"], 0, "Google Cloud offers pre-trained AI APIs for vision, language, and more."),
    mc("Data & AI", "Medium", "Vertex AI is used to:", ["Manage DNS", "Build, deploy, and scale ML models", "Store objects", "Route network traffic"], 1, "Vertex AI is a unified platform to build and deploy machine learning models."),
    mc("Data & AI", "Hard", "Which messaging service enables event-driven, decoupled architectures?", ["Pub/Sub", "Cloud SQL", "Cloud CDN", "Cloud NAT"], 0, "Pub/Sub provides asynchronous messaging for event-driven systems."),
    mc("Data & AI", "Easy", "Structured transactional data is best stored in:", ["Cloud SQL", "Cloud Storage", "Pub/Sub", "Cloud CDN"], 0, "Cloud SQL is a managed relational database for structured transactional data."),
    mc("Security & Operations", "Easy", "Google Cloud's shared responsibility model means security is:", ["Only Google's job", "Shared between Google and the customer", "Only the customer's job", "Not required"], 1, "Security responsibilities are shared between Google Cloud and the customer."),
    mc("Security & Operations", "Medium", "Which service manages user identity and access?", ["Cloud IAM", "BigQuery", "Cloud CDN", "Compute Engine"], 0, "Cloud IAM controls who can do what on which resources."),
    mc("Security & Operations", "Medium", "Cloud Monitoring and Cloud Logging are part of which suite?", ["Google Cloud Operations suite", "BigQuery", "Anthos", "Looker"], 0, "The Google Cloud Operations suite provides monitoring, logging, and tracing."),
    mc("Security & Operations", "Hard", "Cloud Armor primarily protects applications against:", ["High storage costs", "DDoS and web attacks", "Slow SQL queries", "Data duplication"], 1, "Cloud Armor defends applications from DDoS and common web attacks."),
    mc("Security & Operations", "Easy", "The principle of least privilege means:", ["Granting all access", "Granting only the access needed", "Disabling logging", "Sharing root accounts"], 1, "Least privilege grants only the minimum permissions required."),
  ],
  content: [
    { topic: "Infrastructure & Application Modernization", title: "Compute Options on Google Cloud", text: "Google Cloud offers Compute Engine for virtual machines, Google Kubernetes Engine for managed containers, Cloud Run for serverless containers, and Cloud Functions for event-driven code. Choosing depends on control, scalability, and operational overhead." },
    { topic: "Data & AI", title: "Analytics and Machine Learning", text: "BigQuery enables serverless SQL analytics over petabytes of data. Vertex AI provides an end-to-end platform for building and deploying ML models, while pre-trained APIs add vision, speech, and language intelligence with minimal effort." },
    { topic: "Digital Transformation", title: "Why Organizations Adopt Cloud", text: "Cloud adoption drives agility, scalability, and cost efficiency. Consumption-based pricing converts capital expense into operational expense, and managed services free teams to focus on innovation instead of infrastructure." },
    { topic: "Security & Operations", title: "Securing Google Cloud", text: "Cloud IAM enforces least-privilege access, Cloud Armor protects against web attacks, and the Operations suite provides monitoring and logging. Security follows a shared responsibility model between Google and customers." },
  ],
};

const gace: SeedCert = {
  slug: "gcp-ace",
  provider: "Google Cloud",
  code: "ACE",
  title: "Associate Cloud Engineer",
  description:
    "Deploy applications, monitor operations, and manage enterprise solutions on Google Cloud.",
  level: "Associate",
  topics: ["Setting Up Environments", "Planning & Configuring", "Deploying & Implementing", "Operations & Access"],
  examDurationMinutes: 120,
  passingScore: 70,
  accentColor: "#34A853",
  sourceName: "Google Cloud Skills Boost",
  questions: [
    mc("Setting Up Environments", "Easy", "Which command-line tool manages Google Cloud resources?", ["aws cli", "gcloud", "az cli", "kubectl only"], 1, "The gcloud CLI is the primary tool for managing Google Cloud resources."),
    mc("Setting Up Environments", "Medium", "Resources in Google Cloud are organized under which top-level container?", ["Project", "Bucket", "Instance", "Disk"], 0, "Projects are the base-level organizing entity for Google Cloud resources."),
    mc("Setting Up Environments", "Medium", "Which hierarchy level allows central policy across many projects?", ["Folder/Organization", "Single project", "VM instance", "Disk"], 0, "Organizations and folders apply policies across multiple projects."),
    mc("Setting Up Environments", "Hard", "To grant a group access across all projects in a folder, apply IAM at the:", ["VM level", "Folder level", "Disk level", "Object level"], 1, "Applying IAM at the folder level cascades to contained projects."),
    mc("Planning & Configuring", "Medium", "Which service estimates Google Cloud costs before deployment?", ["Pricing Calculator", "Cloud Logging", "Cloud Armor", "Cloud DNS"], 0, "The Google Cloud Pricing Calculator estimates costs in advance."),
    mc("Planning & Configuring", "Easy", "A managed instance group provides:", ["Manual scaling only", "Autoscaling and self-healing for VMs", "Object storage", "DNS routing"], 1, "Managed instance groups autoscale and recreate unhealthy VM instances."),
    mc("Planning & Configuring", "Medium", "Which networking resource connects two VPC networks privately?", ["VPC Peering", "Cloud CDN", "Cloud Armor", "BigQuery"], 0, "VPC Network Peering connects two VPCs using private IPs."),
    mc("Planning & Configuring", "Hard", "To run a workload requiring GPUs for ML training, you would configure:", ["Cloud Storage", "Compute Engine with GPU accelerators", "Cloud DNS", "Pub/Sub"], 1, "Compute Engine supports attaching GPUs for ML and HPC workloads."),
    ms("Planning & Configuring", "Medium", "Which storage classes exist in Cloud Storage? (Select two)", ["Standard", "Nearline", "Glacier", "S3-IA"], [0, 1], "Cloud Storage classes include Standard, Nearline, Coldline, and Archive."),
    mc("Deploying & Implementing", "Medium", "Which command deploys a container to Cloud Run?", ["gcloud run deploy", "gcloud compute ssh", "gcloud dns create", "gcloud iam roles"], 0, "'gcloud run deploy' deploys a container image to Cloud Run."),
    mc("Deploying & Implementing", "Easy", "Which service stores Docker container images on Google Cloud?", ["Artifact Registry", "BigQuery", "Cloud DNS", "Pub/Sub"], 0, "Artifact Registry stores and manages container images and packages."),
    mc("Deploying & Implementing", "Hard", "To deploy a Kubernetes workload, you typically apply a manifest using:", ["kubectl apply", "gsutil cp", "bq query", "gcloud sql"], 0, "'kubectl apply' deploys Kubernetes resources from manifest files."),
    mc("Deploying & Implementing", "Medium", "Infrastructure as Code on Google Cloud is commonly done with:", ["Terraform / Deployment Manager", "Cloud Logging", "Cloud Armor", "Cloud CDN"], 0, "Terraform and Deployment Manager provision infrastructure declaratively."),
    mc("Deploying & Implementing", "Easy", "Which command copies files to a Cloud Storage bucket?", ["gsutil cp", "gcloud run", "bq load", "kubectl get"], 0, "'gsutil cp' copies objects to and from Cloud Storage buckets."),
    mc("Operations & Access", "Medium", "Which service collects logs from Google Cloud resources?", ["Cloud Logging", "Cloud CDN", "Cloud Armor", "BigQuery"], 0, "Cloud Logging aggregates logs from resources and applications."),
    mc("Operations & Access", "Easy", "A service account is used to:", ["Authenticate human users", "Allow applications/services to authenticate", "Store objects", "Route DNS"], 1, "Service accounts let applications and services authenticate to Google Cloud."),
    mc("Operations & Access", "Hard", "Which IAM role type is custom-defined with specific permissions?", ["Basic role", "Predefined role", "Custom role", "Primitive role"], 2, "Custom roles let you define a tailored set of permissions."),
    mc("Operations & Access", "Medium", "To set up alerting on metrics, you would use:", ["Cloud Monitoring", "Cloud DNS", "Artifact Registry", "Cloud CDN"], 0, "Cloud Monitoring creates dashboards and alerting policies on metrics."),
    mc("Operations & Access", "Medium", "Which command grants an IAM role to a user on a project?", ["gcloud projects add-iam-policy-binding", "gcloud compute ssh", "gsutil cp", "bq query"], 0, "'add-iam-policy-binding' grants IAM roles to principals on a project."),
    mc("Operations & Access", "Hard", "To reduce blast radius, you should assign roles using:", ["Primitive owner everywhere", "Least privilege predefined/custom roles", "Shared accounts", "No IAM"], 1, "Assigning least-privilege roles limits the impact of compromised credentials."),
  ],
  content: [
    { topic: "Setting Up Environments", title: "Resource Hierarchy", text: "Google Cloud organizes resources into an Organization, Folders, Projects, and resources. IAM policies applied higher in the hierarchy are inherited downward, enabling centralized governance across many projects." },
    { topic: "Deploying & Implementing", title: "Deploying Workloads", text: "Use gcloud and kubectl to deploy applications. Cloud Run deploys serverless containers, GKE runs Kubernetes workloads, and Artifact Registry stores images. Terraform enables repeatable infrastructure as code." },
    { topic: "Operations & Access", title: "IAM and Service Accounts", text: "Service accounts authenticate applications, while users authenticate via Google identities. Apply least-privilege using predefined or custom roles, and bind roles at the appropriate hierarchy level for cascading access." },
    { topic: "Planning & Configuring", title: "Networking and Storage Choices", text: "VPC networks connect resources privately and can be peered. Cloud Storage classes (Standard, Nearline, Coldline, Archive) balance cost and access frequency. Managed instance groups provide autoscaling and self-healing." },
  ],
};

const CERTS: SeedCert[] = [az900, ai900, clfc02, saac03, gcdl, gace];

async function main() {
  console.log("Clearing existing data...");
  // Live Practice tables reference certifications and users; submissions and
  // attempts reference their parent challenge/lab, so clear those first.
  await db.delete(codingSubmissionsTable);
  await db.delete(labAttemptsTable);
  await db.delete(codingChallengesTable);
  await db.delete(labSimulationsTable);
  // Coach tables reference certifications and exam sessions via FK, so clear
  // them before the data they depend on.
  await db.delete(aiTopicSummariesTable);
  await db.delete(recommendationsTable);
  await db.delete(aiMessagesTable);
  await db.delete(aiConversationsTable);
  // Learning Journey tables reference certifications (and users); clear them
  // before the certifications they depend on. Plan items reference plans.
  await db.delete(learningPlanItemsTable);
  await db.delete(learningPlansTable);
  await db.delete(progressSnapshotsTable);
  await db.delete(learningInsightsTable);
  await db.delete(examAnswersTable);
  await db.delete(examSessionsTable);
  await db.delete(contentChunksTable);
  await db.delete(questionOptionsTable);
  await db.delete(questionsTable);
  await db.delete(certificationsTable);
  await db.delete(learningSourcesTable);

  const sourceNames = [
    {
      name: "Microsoft Learn",
      provider: "Microsoft",
      url: "https://learn.microsoft.com",
      description:
        "Free, official Microsoft training with learning paths and modules for Azure certifications.",
    },
    {
      name: "AWS Skill Builder",
      provider: "AWS",
      url: "https://skillbuilder.aws",
      description:
        "Official AWS digital learning center with courses and labs for AWS certifications.",
    },
    {
      name: "Google Cloud Skills Boost",
      provider: "Google Cloud",
      url: "https://www.cloudskillsboost.google",
      description:
        "Google's official hands-on learning platform with labs and quests for Google Cloud certifications.",
    },
  ];

  const insertedSources = await db
    .insert(learningSourcesTable)
    .values(sourceNames)
    .returning();
  const sourceByName = new Map(insertedSources.map((s) => [s.name, s.id]));

  let totalQuestions = 0;
  let totalChunks = 0;
  const certIdBySlug = new Map<string, number>();

  for (const cert of CERTS) {
    const [insertedCert] = await db
      .insert(certificationsTable)
      .values({
        slug: cert.slug,
        provider: cert.provider,
        code: cert.code,
        title: cert.title,
        description: cert.description,
        level: cert.level,
        topics: cert.topics,
        examDurationMinutes: cert.examDurationMinutes,
        passingScore: cert.passingScore,
        accentColor: cert.accentColor,
      })
      .returning();
    certIdBySlug.set(cert.slug, insertedCert.id);

    for (const q of cert.questions) {
      const [insertedQ] = await db
        .insert(questionsTable)
        .values({
          certificationId: insertedCert.id,
          topic: q.topic,
          difficulty: q.difficulty,
          type: q.type ?? "multiple_choice",
          prompt: q.prompt,
          explanation: q.explanation,
          source: "seed",
        })
        .returning();

      await db.insert(questionOptionsTable).values(
        q.options.map((label, idx) => ({
          questionId: insertedQ.id,
          label,
          isCorrect: q.correct.includes(idx),
          orderIndex: idx,
        })),
      );
      totalQuestions += 1;
    }

    const sourceId = sourceByName.get(cert.sourceName);
    if (sourceId) {
      await db.insert(contentChunksTable).values(
        cert.content.map((c) => ({
          sourceId,
          certificationId: insertedCert.id,
          topic: c.topic,
          title: `${cert.code}: ${c.title}`,
          content: c.text,
        })),
      );
      totalChunks += cert.content.length;
    }
  }

  for (const c of CODING_CHALLENGES) {
    await db.insert(codingChallengesTable).values({
      certificationId: c.certSlug ? certIdBySlug.get(c.certSlug) ?? null : null,
      slug: c.slug,
      title: c.title,
      description: c.description,
      language: c.language,
      difficulty: c.difficulty,
      topic: c.topic,
      starterCode: c.starterCode,
      examples: c.examples,
      constraints: c.constraints,
      testCases: c.testCases,
      hints: c.hints,
      timeLimitSeconds: c.timeLimitSeconds,
      orderIndex: c.orderIndex,
    });
  }

  for (const l of LABS) {
    await db.insert(labSimulationsTable).values({
      certificationId: l.certSlug ? certIdBySlug.get(l.certSlug) ?? null : null,
      slug: l.slug,
      title: l.title,
      description: l.description,
      provider: l.provider,
      difficulty: l.difficulty,
      goal: l.goal,
      requiredComponents: l.requiredComponents,
      tasks: l.tasks,
      guideUrl: l.guideUrl,
      orderIndex: l.orderIndex,
    });
  }

  console.log(
    `Seeded ${CERTS.length} certifications, ${totalQuestions} questions, ${totalChunks} content chunks, ${CODING_CHALLENGES.length} coding challenges, ${LABS.length} labs.`,
  );
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
