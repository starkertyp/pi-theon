# pi-theon

Ein kleines installierbares [Pi-Paket](https://pi.dev): Der Hauptagent plant,
liest zur Orientierung und Prüfung, delegiert Umsetzung **und Tests** und
führt die Ergebnisse zusammen. Inspiriert von
[oh-my-opencode-slim](https://github.com/alvinunreal/oh-my-opencode-slim),
aber ohne eigenen Scheduler, Modell-Presets oder doppelte Agentenrollen.

## Installation und Start

Voraussetzung: Pi mit `before_agent_start.systemPromptOptions` (geprüfte
API-Basis: Pi **1.1.0**) und separat installiertes, aktiviertes
[pi-subagents](https://github.com/nicobailon/pi-subagents) (Vertrag geprüft
gegen **0.79.1**). pi-theon installiert pi-subagents nicht automatisch.

```sh
# Nur falls noch nicht installiert:
pi install npm:pi-subagents

# Lokaler Checkout; kein npm-Release erforderlich:
pi install git:github.com/starkertyp/pi-theon
pi
```

`pi install` ohne `--local` registriert das Paket in deinen persönlichen
Pi-Einstellungen. Für eine Projektinstallation stattdessen im Zielprojekt
`pi install --local /home/elevader/projects/pi-theon` ausführen und dem
Projekt beim Start vertrauen. Das Paket liefert das Profil `documenter` selbst
mit (`agents/documenter.md`, im Manifest als Paket-Agent unter
`pi.subagents.agents` deklariert) und kopiert nichts nach
`~/.pi/agent/agents`; ein Agent gleichen Namens auf Benutzer- oder
Projektebene hat Vorrang vor der Paketversion.

Bei bereits laufendem Pi `/reload` verwenden (oder Pi neu starten).

## Bedienung

```text
/theon simple
/theon factory
/theon off
/theon status
```

Ohne Argument zeigt `/theon` ebenfalls den Status. Standard ist **simple** im
Hauptagenten. Der Schalter gilt nur in der aktuellen Extension-Runtime; neue
Sessions, Sessionwechsel und `/reload` starten wieder mit **simple**.

- **simple** ist das bisherige Verhalten: Delegation an die vorhandenen
  Rollen gemäß Auftrag.
- **factory** nutzt dieselbe Orchestrierung und aktiviert zusätzlich
  explizit den mitgelieferten Skill `theon-factory`
  ([`skills/theon-factory/SKILL.md`](skills/theon-factory/SKILL.md)), dessen
  Phasen, Gates und Referenzen für diesen Auftrag verbindlich sind.
- **on** ist ein Legacy-Alias für **simple** — auch beim Verlassen des
  Factory-Modus: `/theon on` schaltet auf simple zurück.
- **off** entfernt die Theon-Regeln beim nächsten Agentenstart und hebt die
  eigene `edit`/`write`-Sperre sofort auf. Andere Tool-Sperren bleiben
  unberührt; laufende Subagents werden nicht abgebrochen.

Im eingeschalteten Zustand (**simple** oder **factory**) erlaubst du
Delegation im Rahmen deines Auftrags, auch ohne bei
jedem Schritt ausdrücklich „Subagent“ zu sagen. Das ist keine Erlaubnis für
zusätzlichen Scope oder destruktive Aktionen. Beispiel:

> Untersuche den Fehler im Parser und lass worker die kleinste Korrektur
> samt Tests umsetzen. Prüfe das Ergebnis, bevor du Erfolg meldest.

Verwendet werden die vorhandenen Rollen `scout`, `worker`, `reviewer`,
`researcher` und `oracle`, dazu das mitgelieferte Profil `documenter`, das nur
Dokumentation schreibt (Doku-Inhalt, Indexe, Navigation; nie Quellcode, Tests
oder Konfiguration). Nicht jeder Auftrag braucht alle Rollen oder ein
Review. Ein Writer pro cwd/Worktree; native asynchrone Fertigmeldungen wecken
den Hauptagenten ohne Polling. Vor abschließenden Erfolgsmeldungen nach einem
Worker-/Reviewer-Lauf führt der Hauptagent eine beratende Reconciler-Prüfung
über das feste Tool `theon_classifier` aus. Es ist standardmäßig **inaktiv**, wird
nur bei gültiger `theon.classifier`-Konfiguration und eingeschaltetem Theon
aktiviert (siehe „Modelle und Abhängigkeiten“), nimmt genau drei Pflichtfelder
entgegen (`acceptance_criteria`, `worker_report`, `diff_validation_summary`)
und nutzt exakt das dort konfigurierte Modell. Das Ergebnis ist getypt:
`ok` mit `complete`/`gaps`, `skipped` (nicht konfiguriert, ungültig, Theon
aus, Modell nicht verfügbar oder Klassifikator-API fehlt) oder `error`
(Modellauflösung, Provider-Fehler oder fehlerhafte Antwort); `skipped`/`error`
bedeuten sichtbares Überspringen statt Ersatz durch ein anderes Modell. Der
Abgleich mit realem Diff- und Validierungsnachweis bleibt in jedem Fall
Pflicht. Der vollständige kurze Vertrag steht in
[`instructions/orchestrator.md`](instructions/orchestrator.md).

### Modelle und Abhängigkeiten

Dein vorhandenes Pi-Modell (`/model`, Provider-Anmeldung, Thinking) und die
pi-subagents-Konfiguration bleiben maßgeblich. Bei Bedarf Modelle dort über
`subagents.defaultModel` bzw. `subagents.agentOverrides.<rolle>.model`
konfigurieren, nicht in Theon. Theon setzt weder Chat- noch Subagent-Modelle und ändert keine
fremden Tool-Listen oder Capability Ceilings; das einzige Tool, das Theon
selbst aktiviert oder deaktiviert, ist der beratende `theon_classifier`,
dessen Modell `theon.classifier` benennt. Web-Recherche benötigt die von pi-subagents
vorgesehenen Web-Tools im Kind (z. B. pi-web-access).

Theon erkennt ein aktives `subagent` oder den Lazy-Loader `subagents_enable`.
Fehlen beide, warnen Start/Status und der Modell-Prompt mit konkreten
Schritten: pi-subagents installieren/aktivieren, neu starten oder `/reload`
und `/subagents-doctor` prüfen. Bis dahin sind Lesen und Planung möglich;
keine vorgetäuschte Delegation und kein stiller CLI-Fallback. Für bewusste
direkte Arbeit `/theon off` verwenden. Tool-Präsenz beweist noch keinen
erfolgreichen Launch; Laufzeitfehler müssen gemeldet werden.

#### Reconciler-Klassifikator: `theon.classifier`

Die beratende Klassifikator-Prüfung ist standardmäßig **aus** und wird über
normale Pi-Einstellungen aktiviert: global in `~/.pi/agent/settings.json`
oder pro Projekt in `.pi/settings.json` (Projekt gewinnt; `false` im
Projekt deaktiviert ein global konfiguriertes Objekt):

```json
"theon": {
  "classifier": { "provider": "<provider>", "model": "<model-id>" }
}
```

Fehlt der Schlüssel oder ist er `false`, bleibt die Prüfung aus. Jedes
andere Format (auch `true`) erzeugt eine sichtbare Warnung mit der
erwarteten Form; nur der Klassifikator bleibt aus, Theon läuft sonst
normal weiter und Einstellungsdateien werden nie umgeschrieben. Theon
liest den zusammengeführten Snapshot des Hosts bei jedem Agentenstart neu;
wann Änderungen auf der Platte sichtbar werden, bestimmt Pi (Reload,
Neustart) — Theon ergänzt kein Caching und keinen Hot-Reload.

Bei aktivierter Konfiguration registriert die Extension das feste Tool
`theon_classifier` (standardmäßig inaktiv; aktiv nur solange Theon an ist
und die Konfiguration gültig ist). Vor einer Erfolgsmeldung ruft der
Hauptagent es einmal mit genau drei Pflichtfeldern auf: `acceptance_criteria`
(Kriterien, erwartete Nachweise und Validierungsbefehle des Briefs,
wortgetreu), `worker_report` (Zusammenfassung des Worker-/Reviewer-Laufs)
und `diff_validation_summary` (eigene Lesart des realen Diffs und der
tatsächlichen Validierungsergebnisse). Leere Felder werden abgewiesen. Das
Tool baut Klassifikator-State und Fragen selbst auf — eine typisierte
met/gap-Frage pro Kriterium — und löst exakt das konfigurierte Modell über
die Modellregistry auf; kein Ersatz, keine automatische Auswahl.

Das Ergebnis ist getypt: `status: "ok"` mit `complete: boolean` und
`gaps: string[]` (jede Lücke nennt das unerfüllte Kriterium und den fehlenden
Nachweis) samt Usage; `status: "skipped"` mit Grund (nicht konfiguriert,
`false`, ungültiger Wert, Theon aus, Modell nicht verfügbar oder fehlende
Klassifikator-API im Host); oder `status: "error"` mit `isError` und
`stopReason`/`errorMessage` (fehlgeschlagene Modellauflösung, Provider-Fehler
oder Antwort ohne gültige met/gap-Antwort). Bei `skipped` und `error` gilt
die Prüfung als übersprungen („no finding“): sichtbar im Abschlussbericht
mit zurückgegebenem Grund melden, ohne die Phase abzubrechen oder die
Konfiguration zu ändern, und es bei der nächsten fälligen Prüfung mit demselben
Modell erneut versuchen. Die Befunde sind beratend und unverbindlich; die
Abgleichung mit realem Diff- und Validierungsnachweis bleibt immer Pflicht.

## Grenzen und Kind-Sessions

- **Keine Sandbox:** Nur Aufrufe der exakt benannten Tools `edit` und `write`
  werden im Hauptagenten durch `tool_call` blockiert. Bash, Codemode,
  benutzerdefinierte Tools und Extensions können weiterhin schreiben.
  Read-only-Shell und Delegation sind dort **Prompt-Policy**, keine technische
  Sicherheitsgarantie. Das Paket läuft mit den Rechten von Pi.
- pi-subagents lädt in normalen lokalen Vordergrund-Kindern keine ambienten
  Parent-Extensions. Im Hintergrund-Runner ist `PI_SUBAGENT_CHILD=1` gesetzt;
  Theon registriert dort **gar nichts**. Kind-Writer behalten ihre eigenen
  Schreibtools. Die Parent-Toolauswahl ändert Theon nur für sein eigenes
  `theon_classifier`-Tool (siehe Reconciler-Klassifikator).
- **Nicht unterstützt:** Theon ausdrücklich über `extensions` oder
  `subagentOnlyExtensions` in Vordergrund-Kinder injizieren. Diese teilen den
  Parent-Prozess und haben keinen verlässlichen dokumentierten Kind-Marker.
  Theon ist ein Paket für den Hauptagenten, keine Child-Extension.
- Geforkte Kinder können Parent-Historie als Referenz erben; die Regeln sind
  ausdrücklich nur an den Parent adressiert. Neue Worker erhalten einen
  eigenständigen Brief und sollen nicht rekursiv delegieren. Die normale
  Rekursionsgrenze und Tool-Verfügbarkeit gehören pi-subagents.
- Andere Prompt-Abschnitte und aktive Tools bleiben erhalten. Ein vorheriger
  vollständiger Prompt-Override wird mit erhaltenem Text ergänzt. Später
  geladene Extensions können den Prompt erneut überschreiben; widersprüchliche
  Policies müssen im eigenen Setup abgestimmt werden.
- Kein eigener Scheduler, keine Persistenz des Schalters, keine automatischen
  Modellwechsel, Commits oder Veröffentlichungen.

## Prüfen

Keine neuen Runtime- oder Test-Abhängigkeiten; für Tests Node.js mit
integriertem Test-Runner verwenden (hier Node **24**).

```sh
npm test
npm pack --dry-run
```

Die Tests prüfen Extension-Hooks mit einem kleinen Pi-API-Testdouble:
Parent/Async-Kind-Trennung, exakten Kind-Marker, Schalter und reversible
Sperre ohne Tool-Änderung, fehlende/verspätete Dependency, Lazy-Loader,
Prompt-Komposition und Manifest. Sie starten keine Modelle und keine
verschachtelten Subagents. Für einen manuellen End-to-End-Check im eigenen
Setup: Status prüfen, einen kleinen Worker-Auftrag ausführen lassen,
Kind-Schreibtools/Fertigmeldung kontrollieren und anschließend `off` testen.
