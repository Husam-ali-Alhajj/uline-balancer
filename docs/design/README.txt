U-Line Balancer: design reference (16 Dec 2026)

Files in design/ are the boards of the design canvas "U-Line Balancer: app design".
Each .dc.html is plain HTML and CSS and can be opened or read as a layout reference.

  Main.dc.html       Dashboard
  Balance.dc.html    Balance a line (guest, manual input and Excel import)
  Result.dc.html     Run result: summary, line layout (U diagram), station load, recommendations, stations table
  History.dc.html    History (runs list)
  Account.dc.html    Account
  UDiagram.dc.html   U diagram detail: 5, 3, 8 and 15 stations, and how it behaves
  Report.dc.html     PDF report, two A4 pages
  States.dc.html     Loading, error and rate-limit states
  canvas.json        Board positions and sizes

U diagram rules
  Workstations are boxes numbered S1, S2, ... along the U: down the front arm, along the bottom, up the back arm.
  Operators W1, W2, ... stand in the middle; each serves two opposite workstations (W1: S1 and the last one).
  The result tables list operators (W#), which are the backend's stations. A side with no tasks has no box.
  The bottom row follows the number of stations: the last operator's two workstations sit at the bottom up to 6 operators,
  the last 2 operators for 7 to 12, the last 3 for 13 to 18. The diagram gets wider as the bottom row grows.
  Above 8 operators the diagram uses the compact form (single-line boxes, no times).
  Colours, fonts and spacing are in the style attributes of each board. Fonts: IBM Plex Sans and IBM Plex Mono.

reference/
  udiag_reference.py   The exact layout and numbering of the U diagram as code. Port it to React with the same geometry.
  tokens.txt           Colours, fonts and radii.
