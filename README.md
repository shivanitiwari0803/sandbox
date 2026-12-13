# AI-Powered Coding Sandbox Platform

# AI-Powered Coding Sandbox Platform

An AI-powered coding sandbox platform designed to provide isolated, dynamically provisioned development environments where users can interact with an AI agent to create and modify application code.

The platform uses Docker and Kubernetes to manage sandbox environments, Node.js microservices for backend operations, and an AI orchestration layer to enable AI-assisted code generation.

<details>
  <summary><strong>Project Status: Work in Progress</strong></summary>

  This project is actively under development. Core infrastructure and sandbox orchestration are being built, while AI integration, authentication, notification handling, and end-to-end workflows are still evolving.

  Features, architecture, and implementation details may change as development progresses.

</details>

## 🚀 Project Overview

The goal of this project is to build a development environment similar to AI-powered coding platforms, where users can interact with an AI agent to generate and modify code inside isolated sandbox environments.

Instead of running every project in the same environment, the platform dynamically provisions separate Kubernetes resources for individual sandboxes.

The system is being developed around a microservices-based architecture.

## ✨ Key Features & Development Progress

### 1. Dynamic Sandbox Provisioning

- Dynamically create sandbox environments using Kubernetes.
- Generate unique identifiers for individual sandboxes.
- Create dedicated Kubernetes Pods and Services.
- Run sandbox and agent containers within the same Pod.
- Use shared storage between containers through Kubernetes `emptyDir` volumes.

### 2. Sandbox Agent

- Built an Express.js-based agent service.
- Provides APIs for listing project files.
- Supports reading existing files.
- Supports creating new files and updating existing files.
- Uses a shared workspace for communication between the agent and sandbox containers.

### 3. Routing & Service Discovery

- Implemented a router service to manage sandbox-related traffic.
- Uses Kubernetes Services for internal communication.
- Configured Ingress routing for API requests and dynamic sandbox preview URLs.
- Supports routing requests to individual sandbox environments.

### 4. AI Orchestration

- Developing an AI orchestration service for processing user prompts.
- Integrating LLM capabilities with sandbox file-management tools.
- Exploring AI-assisted code generation and modification workflows.

### 5. Containerization & Kubernetes

- Containerized application services using Docker.
- Uses Kubernetes Deployments, Services, Ingress, and RBAC.
- Configured ServiceAccounts and resource-management permissions.
- Uses Skaffold for development and deployment workflows.

### 6. Additional Services

- Authentication service for user access management.
- Notification service using asynchronous messaging.
- Redis integration for sandbox lifecycle tracking.

These services and integrations are being developed and tested as part of the overall platform.

## 🏗️ System Architecture

The platform follows a microservices-based architecture in which individual services handle specific responsibilities.

### High-Level Architecture

```mermaid
flowchart TD
    U[User / Frontend] --> I[Kubernetes Ingress]

    I --> R[Router Service]
    I --> S[Sandbox Service]
    I --> A[AI Orchestration Service]

    R --> DS[Dynamic Sandbox Services]

    DS --> P[Kubernetes Sandbox Pod]

    P --> SC[Sandbox Container - Vite]
    P --> AC[Agent Container - Express]

    A --> AC

    AUTH[Authentication Service]
    N[Notification Service]
    REDIS[(Redis)]
    
    AUTH --> U
    S --> REDIS
    S --> DS
    N --> S
```

*Architecture is evolving as service integrations are completed.*

### Sandbox Environment

Each dynamically provisioned sandbox Pod contains two main containers:

**Sandbox Container**

- Runs the application development environment.
- Uses a Vite-based template.
- Serves the application preview.

**Agent Container**

- Runs an Express.js service.
- Exposes file-management APIs.
- Reads and modifies files inside the shared workspace.
- Enables communication between the AI orchestration layer and the sandbox environment.

Both containers share a Kubernetes `emptyDir` volume for workspace file access.

## 🛠️ Tech Stack

| Category             | Technologies                                    |
| -------------------- | ----------------------------------------------- |
| Frontend             | React.js, JavaScript                            |
| Backend              | Node.js, Express.js                             |
| AI Integration       | LLM APIs, AI Agent Orchestration                |
| Containerization     | Docker, Docker Compose                          |
| Orchestration        | Kubernetes                                      |
| Development Workflow | Skaffold, kubectl                               |
| Caching & Lifecycle  | Redis                                           |
| Messaging            | RabbitMQ                                        |
| Infrastructure       | Kubernetes Ingress, RBAC, Services, Deployments |

## 📁 Repository Structure

```text
sandbox/
│
├── AI orchestration/
│   └── AI agent and orchestration services
│
├── Auth/
│   └── Authentication service
│
├── Notification/
│   └── Notification and messaging service
│
├── frontend/
│   └── Frontend application
│
├── sandbox/
│   ├── agent/
│   │   └── Agent service
│   ├── server/
│   │   └── Sandbox management service
│   └── template/
│       └── Sandbox application template
│
├── k8s/
│   └── Kubernetes manifests
│
├── skaffold.yml
└── README.md
```

*Directory descriptions are logical summaries; individual implementation files may change.*

## ⚙️ Prerequisites

Before running the project, ensure you have:

- Node.js and npm
- Docker Desktop
- Kubernetes enabled in Docker Desktop
- kubectl
- Skaffold
- Git

## 🚀 Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/shivanitiwari0803/sandbox.git
```

### 2. Navigate to the Project

```bash
cd sandbox
```

### 3. Start Docker Desktop

Ensure Docker Desktop is running and Kubernetes is enabled.

Verify the Kubernetes connection:

```bash
kubectl cluster-info
```

### 4. Configure Environment Variables and Secrets

Configure the required environment variables and Kubernetes Secrets for the individual services.

**Important:** Never commit API keys, database credentials, OAuth secrets, JWT secrets, or other sensitive configuration to GitHub.

### 5. Deploy Using Skaffold

From the project root, run:

```bash
skaffold dev
```

Skaffold manages the development build and deployment workflow using the project's configuration.

*Deployment may require additional service configuration and secrets depending on your local environment.*

## 🔍 Engineering Concepts Explored

This project provides practical experience with:

- Microservices architecture
- Dynamic Kubernetes resource provisioning
- Container orchestration
- Kubernetes networking and service discovery
- Ingress-based routing
- RBAC and ServiceAccounts
- Docker container communication
- Shared volumes between containers
- AI agent and tool integration
- Redis-based lifecycle tracking
- Asynchronous messaging with RabbitMQ
- Distributed application debugging

## 🎯 Project Objective

The long-term objective is to develop a scalable AI-powered coding environment where users can create projects, interact with an AI coding agent, and preview generated applications inside isolated sandbox environments.

The project is an ongoing exploration of AI agent orchestration, backend engineering, containerization, and Kubernetes-based infrastructure.

## 👩‍💻 Author

**Shivani Tiwari**

Full Stack Developer | Backend & Cloud-Native Development

- GitHub: [https://github.com/shivanitiwari0803](https://github.com/shivanitiwari0803)
- LinkedIn: [https://www.linkedin.com/in/shivani-tiwari-8571a729a/](https://www.linkedin.com/in/shivani-tiwari-8571a729a/)

---

⭐ If you're interested in AI-powered development environments, feel free to explore the repository.
