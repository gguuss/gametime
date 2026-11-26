# GameTime Roadmap

Planned features and milestones for evolving GameTime from a general-purpose turn timer into a rich board game session tracker and analytics tool.

## Near-Term Improvements

- **Turn History & Undo**: Log individual turn durations (not just cumulative totals) and allow undoing accidental taps.
- **Per-Turn Statistics**: Show average turn length, longest single turn, and current turn duration alongside total elapsed time.
- **Round Tracking**: Track game rounds automatically when turn order wraps around, with round-by-round breakdowns.
- **Optional Audio / Haptic Cues**: Subtle vibration or chime on turn switch and configurable soft turn-time reminders.
- **Offline PWA Support**: Add a web app manifest and service worker so GameTime can be installed to a phone's home screen and used completely offline.

## Game-Specific Presets & Statistics Charting

Tailored modes and charts designed around the structure and pacing of specific tabletop games:

### Twilight Imperium 4 (TI4)
- **Phase-Aware Timing**: Track time across Strategy Phase, Action Phase, Status Phase, and Agenda Phase (including Agenda debate/voting time vs. individual tactical turns).
- **Initiative Order Tracking**: Reorder active turn progression each round based on Strategy Card numbers (`1` Leadership through `8` Imperial) rather than fixed seating order.
- **Faction & Victory Point Overlay**: Assign TI4 factions to players and chart time spent per round, time per VP scored, and pass timing per round.
- **Session Pacing Charts**: Multi-round timeline and stacked bar/area charts showing how round lengths evolve from early expansion to late-game endgame turns.

### Chess
- **Chess Clock Mode**: Dual-player countdown clocks with Fischer increment (`+2s`, `+5s`, `+10s`), Bronstein delay, and standard time controls (Bullet, Blitz, Rapid, Classical).
- **Move-by-Move Time Chart**: Plot time spent per move (ply) for White vs. Black to highlight opening speed, middlegame time sinks, and time trouble.
- **Time-Remaining Curve**: Graph remaining clock time across move numbers alongside average seconds per move and longest thinks.

### Other Game Profiles
- **Custom Presets**: Save reusable templates for favorite games (e.g., *Catan*, *Terraforming Mars*, *Root*, *Dune: Imperium*) with default player counts, turn-order rules, and optional countdowns.

## Export & Sharing

- **Post-Game Summary Card**: Shareable end-of-game recap image/summary showing total game duration, player percentages, fastest/slowest turns, and charts.
- **JSON / CSV Export**: Export raw turn logs for deeper analysis or league tracking.
