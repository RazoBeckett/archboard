# Compact examples

Examples use Mermaid so they remain recognizable and runnable in common renderers. The patterns are adapted from the testing project named in each section; the source files are Archboard JSON canvases.

## Architecture / component

Adapted from `2_system_architecture.json`: user interfaces feed an API router, which delegates to services and external/data adapters.

```mermaid
flowchart LR
  Actor[Client / technician] --> UI[Web interfaces]
  UI --> API[API router]
  API --> Auth[Authentication]
  API --> Tickets[Ticket service]
  Tickets --> Mail[Email adapter]
  Mail --> Provider[(Email provider)]
  Tickets --> DB[(PostgreSQL)]
```

The left-to-right layers make dependency direction easy to scan. A grouped container can clarify ownership when the canvas supports boundaries; avoid inventing deployment placement in this view.

## Context data-flow

Adapted from `3_dfd_level0_context_diagram.json`: external actors exchange distinct payloads with one system boundary.

```mermaid
flowchart LR
  Requester[Client contact] -->|ticket details| System((Ticket system))
  System -->|ticket reference| Requester
  Technician[Technician] -->|status, replies| System
  System -->|assigned tickets| Technician
  Admin[Administrator] -->|accounts, assignments| System
  System -->|reports| Admin
  System -->|send requests| Email[Email service]
```

Pair opposite flows with clear payload labels. Keep the system as one process at context level; expand its internals in a separate DFD or component view.

## Sequence

The ticket receive/validate/create path is adapted from `5_dfd_level_2_ticket_management.json`. This sequence presents an illustrative runtime scenario, not extra claims about the source’s exact call protocol.

```mermaid
sequenceDiagram
  actor Client
  participant API
  participant Ticket as Ticket service
  participant DB as Database
  Client->>API: Submit ticket details
  API->>Ticket: Create ticket
  Ticket->>Ticket: Validate input and entitlement
  Ticket->>DB: Insert ticket
  DB-->>Ticket: Ticket ID
  Ticket-->>API: Created ticket
  API-->>Client: Ticket reference
```

Vertical order carries time, and the return messages distinguish results from requests. Add `alt`/`opt` branches only when the scenario needs them.

## ER / data model

Adapted from `6_erd.json`: tickets reference an organization and product; messages belong to a ticket.

```mermaid
erDiagram
  ORGANIZATION ||--o{ TICKET : raises
  PRODUCT ||--o{ TICKET : concerns
  TICKET ||--o{ TICKET_MESSAGE : has
  USER ||--o{ TICKET_MESSAGE : writes
  ORGANIZATION {
    text id PK
    text name
  }
  TICKET {
    text id PK
    text organization_id FK
    text product_id FK
  }
  TICKET_MESSAGE {
    text id PK
    text ticket_id FK
    text author_id FK
  }
```

Cardinality belongs on the relationship, while keys are marked on attributes. Include only fields needed for the question; the source ERD has further fields and relationships.

## Process / workflow

Adapted from `5_dfd_level_2_ticket_management.json`: the labeled ticket steps are represented as a process, with an explicit validation decision.

```mermaid
flowchart TD
  Start([Request received]) --> Validate[Validate input and entitlement]
  Validate -->|valid| Create[Create or update ticket]
  Validate -->|invalid| Reject[Return validation error]
  Create --> Assign[Assign or claim ticket]
  Assign --> Update[Update status and priority]
  Update --> Notify[Notify stakeholders]
  Notify --> End([Ticket handled])
```

Verb-first steps and labeled branches make the progression legible. Do not turn this into a sequence unless participant-to-participant message order matters.

## Deployment and network

The system architecture source `2_system_architecture.json` identifies a Cloudflare Worker API, Neon PostgreSQL, and an external email provider. This compact deployment/network view uses those named elements; the trust boundary and HTTPS link are illustrative unless verified in the target environment.

```mermaid
flowchart LR
  subgraph Public["Public network"]
    Browser[Browser]
  end
  subgraph Hosted["Hosted services"]
    Worker[Cloudflare Worker]
    DB[(Neon PostgreSQL)]
  end
  subgraph External["External provider"]
    Email[Email service]
  end
  Browser -->|HTTPS| Worker
  Worker -->|SQL over secure connection| DB
  Worker -->|HTTPS email API| Email
```

Zones communicate trust and placement; edge labels communicate protocols. Verify actual regions, private links, gateways, and security controls before adding them.
