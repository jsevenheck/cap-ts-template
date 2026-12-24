import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { relative, resolve } from "node:path";

// Prinzip: Alles ist erlaubt, was hier nicht ausdrücklich verboten ist (auch alle MCP-Tools).
// Gegenstück für Claude Code: .claude/settings.json — beide Listen synchron halten.

// ─── Dateien ──────────────────────────────────────────────────────────────────

// Secrets: weder lesen noch schreiben (.env.example ist erlaubt)
const SECRET_FILES = [
  /(?:^|\/)\.env(?!\.example$)(\.[^/]*)?$/,
  /(?:^|\/)default-env\.json$/, // lokale Service-Credentials (VCAP_SERVICES, Destinations)
  /(?:^|\/)default-services\.json$/,
  /(?:^|\/)\.cdsrc-private\.json$/, // cds bind-Metadaten
  /\.(pem|key|p12|pfx|crt|cer)$/,
  /(?:^|\/)\.git\//, // .git/config kann Tokens enthalten
];

// Die Verbotslisten selbst ändern nur Menschen
const POLICY_FILES = [/(?:^|\/)\.claude\/settings\.json$/, /(?:^|\/)\.pi\/extensions\/policy\.ts$/];

// ─── Shell ────────────────────────────────────────────────────────────────────

// Befehlsanfang: Zeilenanfang oder nach ; & | ( — sonst ließe sich ein Verbot mit "cd x && …" umgehen
const CMD = String.raw`(?:^|[;&|(\n])\s*`;
const cmd = (pattern: string) => new RegExp(CMD + pattern);

const SHELL_DENY = [
  // Destruktive Git-Operationen
  cmd(String.raw`git\s+(merge|rebase|reset|clean)(?![\w-])`),
  cmd(String.raw`git\s+checkout\s+--(\s|$)`), // verwirft Dateiänderungen

  // Destruktives Löschen, Root-Rechte
  cmd(String.raw`rm(?=[^;&|\n]*\s-[a-zA-Z]*[rR])(?=[^;&|\n]*\s-[a-zA-Z]*f)`),
  cmd(String.raw`(sudo|su)\b`),

  // Fremde Skripte direkt ausführen, Tunnel
  /\b(curl|wget)\b.*\|\s*(ba|z)?sh\b/,
  /\bngrok\b/,
  /\bssh\s+-R\b/,

  // Deploy & Publish
  cmd(String.raw`npm\s+publish\b`),
  cmd(String.raw`cf\s+(push|login)\b`),
  cmd(String.raw`(npx\s+)?cds\s+deploy\b`),

  // Secrets über Shell-Tools auslesen
  /\b(cat|less|more|head|tail|grep|rg|awk|sed|cp|mv|base64|source|Get-Content|gc|type)\b[^;&|\n]*?[\s\/"'=](\.env(?!\.example\b)(\.[\w-]+)?|default-(env|services)\.json|\.cdsrc-private\.json|[\w.\/-]+\.(pem|key|p12|pfx|crt|cer))(?=$|[\s"';&|)])/,
];

// ─── Extension ────────────────────────────────────────────────────────────────

const matches = (input: string, patterns: RegExp[]) => patterns.some((re) => re.test(input));

export default function (pi: ExtensionAPI) {
  pi.on("tool_call", async (event, ctx) => {
    const { toolName } = event;
    const input = event.input as Record<string, unknown> | undefined;

    if (toolName === "bash" || toolName === "powershell") {
      const command = String(input?.command ?? "").trim();
      if (matches(command, SHELL_DENY)) {
        return { block: true, reason: `Shell-Befehl blockiert (Denylist): ${command}` };
      }
      return;
    }

    const isWrite = toolName === "write" || toolName === "edit";
    if (!isWrite && toolName !== "read" && toolName !== "grep") return;

    const rawPath = String(input?.path ?? "");
    if (!rawPath) return;
    const absPath = resolve(ctx.cwd, rawPath).replace(/\\/g, "/");
    const relPath = relative(ctx.cwd, absPath).replace(/\\/g, "/");

    if (matches(absPath, SECRET_FILES)) {
      return { block: true, reason: `${toolName} blockiert (Secret): ${relPath}` };
    }
    if (isWrite && matches(absPath, POLICY_FILES)) {
      return { block: true, reason: `${toolName} blockiert (Agent-Policy): ${relPath}` };
    }
    // Schreiben nur im Projekt
    if (isWrite && (/^\.\.(\/|$)/.test(relPath) || /^([A-Za-z]:)?\//.test(relPath))) {
      return { block: true, reason: `${toolName} außerhalb des Projekts blockiert: ${absPath}` };
    }
  });
}
