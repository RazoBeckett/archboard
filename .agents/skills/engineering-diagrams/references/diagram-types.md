# Diagram types

Choose one primary question per view. Split a broad system into linked views when one canvas would mix structural, behavioral, and physical concerns.

| Form | Use it to answer | Show | Keep out |
|---|---|---|---|
| System context | Who or what interacts with the system? | System boundary, external actors/systems, named exchanges | Internal modules |
| Architecture / component | What are the major parts and their dependencies? | Layers, services, adapters, stores, ownership boundaries | Every class or function |
| Data-flow (DFD) | Where does data enter, change, persist, and leave? | External entities, processes, data stores, labeled flows | Call timing and infrastructure placement |
| Sequence | What happens, and in what order, for one scenario? | Participants, ordered messages, returns, branches, async handoffs | The complete architecture |
| Deployment / infrastructure | Where does software run and what manages it? | Runtime units, environments, cloud resources, networks, deployment links | Business process detail |
| Network | How do endpoints connect and across which zones? | Subnets/zones, gateways, endpoints, protocols, trust boundaries | Application internals |
| ER / data model | What data is stored and how is it related? | Entities/tables, keys, attributes, cardinality, identifying relationships | Runtime message order |
| Process / workflow | What steps, decisions, and outcomes occur? | Start/end, actions, decision branches, actors or swimlanes | Hidden implementation detail |

## Selection cues

- Choose **context** for a boundary conversation; choose **architecture/component** when the audience needs internals.
- Choose **data-flow** when payload movement or persistence matters; choose **sequence** when timing, order, retries, or alternate outcomes matter.
- Choose **deployment** for placement and operations; choose **network** when reachability, protocol, segmentation, or trust is the focus. Combine them only when the audience needs both.
- Choose **ER/data model** for entities, keys, and cardinality; choose **workflow** for human or business decisions and paths.
- A single scenario can connect a sequence and a component diagram, but each view should retain its own scope and reading grammar.
