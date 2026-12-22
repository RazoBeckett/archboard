# Archboard

Archboard is a diagramming app where a signed-in user draws, saves, shares, and presents architecture diagrams.

## Language

**Project**:
A named, saved diagram that one user owns. A Project is the unit the user opens, renames, moves into a **Workspace**, shares, and presents.
_Avoid_: File, document, board

**Diagram**:
The nodes, edges, and optional reference image inside a **Project**.
_Avoid_: Chart, drawing, canvas

**Workspace**:
A folder that groups a user's **Projects**. A Project sits in at most one Workspace.
_Avoid_: Folder, collection, group

**Share**:
A public image of a **Project**, published as PNG or SVG. A Project can have one Share per format.
_Avoid_: Export, link, publish

**Presentation**:
A **Project** shown full screen for presenting, with pen and highlighter tools for annotating the diagram.
_Avoid_: Slideshow, deck, present mode
