# Aim per group and scope suggestions: design

## Intent
Before shooting a group, the shooter marks where they are aiming. When the group is done (or while it is in progress) the app shows how far the group landed from that aim and how many scope clicks fix it. The aim can change during the session; every group is tied to the aim that was set before it.

## Goals
- Set an aim point on the live screen at any time. It applies to the next group that has not started, and stays for later groups until changed (also across **Clear**).
- Each group card shows the miss in metric (cm/mm, right/left, high/low), the angular error in mrad and MOA, and the clicks to correct, for the scope's click value.
- Click value is chosen from presets (mrad: 0.05, 0.1; MOA: 1/8, 1/4, 1/2, 1). Default 0.1 mrad.
- All inputs and calculations are metric: distance in metres, positions in millimetres. MOA appears only as a display unit, using 1 MOA = 0.2909 mm per metre.

## Non-goals
Imperial units, ballistic tables, saving the click value between app launches (nothing persists yet).

## Decisions
- **Where the aim is stored:** a list of `{ fromShot, point }`, keyed by the index of the first shot it applies to, not by group number. Changing "shots per group" later regroups the hits, and the aim still follows the shots it was set for.
- **Which group an aim applies to:** the aim set when the current group has no shots applies to it. If the group already has shots, it applies from the next group, and the screen says "from group N".
- **Default aim:** the target centre until one is set. **Recalibrate** clears the aims; **Clear** keeps the last one.
- **Partial group:** shows the same line from 2 shots, marked "so far".
- **Sight screen:** shows the chosen group's own aim (read-only there), the angular details, and the click-value presets.

## Approaches
1. One global aim (the existing `aim`). Rejected: contradicts "each group tied to its own aim".
2. Aim stored per group number. Rejected: breaks when shots-per-group changes.
3. Aim stored per first-shot index. **Chosen.**

## Testing
Domain unit tests for click sizes (mrad and MOA presets), corrections, which aim a group uses, and which shot an aim starts from; reducer tests for set, clear, recalibrate and regroup; emulator check of the live and sight screens.
