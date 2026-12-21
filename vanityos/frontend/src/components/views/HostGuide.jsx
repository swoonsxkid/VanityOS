import { Download, Smartphone, Cloud, Rocket } from "lucide-react";
import { PageHeader } from "../os/PageHeader";
import { Window } from "../os/Window";

const Step = ({ n, children }) => (
  <li className="flex gap-4">
    <span className="mono mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded border border-[var(--os-line)] text-[11px] text-[var(--os-accent)]">{n}</span>
    <div className="text-sm leading-6 text-[var(--os-dim)] [&_b]:text-[var(--os-text)] [&_code]:mono [&_code]:rounded [&_code]:bg-[#0b0c0f] [&_code]:px-1.5 [&_code]:text-[var(--os-accent)]">{children}</div>
  </li>
);

const Guide = ({ title, icon: Icon, testId, delay, children }) => (
  <Window title={title} testId={testId} delay={delay}>
    <div className="p-6">
      <div className="mb-5 flex items-center gap-2 text-[var(--os-text)]"><Icon size={16} className="text-[var(--os-accent)]" /></div>
      <ol className="space-y-4">{children}</ol>
    </div>
  </Window>
);

export const HostGuide = () => (
  <div className="space-y-8">
    <PageHeader eyebrow="system" title="Host & download">Grab the full source, then run it on your phone, on a free host, or with one-click deploy.</PageHeader>

    <Window title="~/downloads/vanityos-source.zip" testId="download-window">
      <div className="flex flex-wrap items-center gap-4 p-6">
        <a href="/vanityos-source.zip" download className="os-btn os-btn-primary" data-testid="download-source-button"><Download size={14} />Download website + bot (.zip)</a>
        <span className="text-xs text-[var(--os-dim)]">Includes backend, bot, a ready-built website and a README. No secrets inside — you add your own bot token.</span>
      </div>
    </Window>

    <Guide title="option-a · free cloud (Render + MongoDB Atlas)" icon={Cloud} testId="guide-cloud" delay={60}>
      <Step n="1">Create a free database on <b>mongodb.com/atlas</b> (M0 Free). Under Network Access allow <code>0.0.0.0/0</code>, then copy the connection string — that's your <code>MONGO_URL</code>.</Step>
      <Step n="2">Upload the unzipped folder to a new <b>GitHub</b> repo (github.com → New → "uploading an existing file").</Step>
      <Step n="3">On <b>render.com</b> → New → Web Service → pick the repo. Root directory <code>backend</code>, build <code>pip install -r requirements-selfhost.txt</code>, start <code>uvicorn server:app --host 0.0.0.0 --port $PORT</code>.</Step>
      <Step n="4">Add environment variables: <code>MONGO_URL</code>, <code>DB_NAME</code>=vanityos, <code>JWT_SECRET</code>=any long random text, <code>DISCORD_BOT_TOKEN</code>, <code>CORS_ORIGINS</code>=*.</Step>
      <Step n="5">Deploy. The website is served from the same link (e.g. <code>https://vanityos.onrender.com</code>) — open it and create your password.</Step>
      <Step n="6">Free Render sleeps after 15 min idle, which pauses the scanner and bot. Keep it awake free with <b>uptimerobot.com</b>: HTTP monitor on <code>https://your-app.onrender.com/api/</code> every 5 minutes.</Step>
    </Guide>

    <Guide title="option-b · run on your Android phone (Termux)" icon={Smartphone} testId="guide-mobile" delay={120}>
      <Step n="1">Install <b>Termux</b> from F-Droid (not the Play Store version). Do step 1 of option A to get a free <code>MONGO_URL</code>.</Step>
      <Step n="2">In Termux: <code>pkg update && pkg install python rust unzip</code> then <code>termux-setup-storage</code>.</Step>
      <Step n="3">Unzip: <code>cd ~ && unzip /sdcard/Download/vanityos-source.zip -d vanityos && cd vanityos/backend</code></Step>
      <Step n="4"><code>pip install -r requirements-selfhost.txt</code> (first run takes a few minutes).</Step>
      <Step n="5"><code>cp .env.example .env && nano .env</code> — fill in MONGO_URL, JWT_SECRET and DISCORD_BOT_TOKEN. Save with Ctrl+O, exit Ctrl+X.</Step>
      <Step n="6">Start: <code>uvicorn server:app --host 0.0.0.0 --port 8001</code> and open <code>http://localhost:8001</code> in your phone browser. Other devices on the same Wi-Fi can use your phone's IP.</Step>
      <Step n="7">Keep it running: pull down the Termux notification → <b>Acquire wakelock</b>, and turn off battery optimisation for Termux. iPhone can't run servers — use option A or C and "Add to Home Screen".</Step>
    </Guide>

    <Guide title="option-c · one-click deploy (always on)" icon={Rocket} testId="guide-deploy" delay={180}>
      <Step n="1">Back in the Emergent chat, press <b>Deploy</b>. You get a permanent link, the bot stays online 24/7, and your token is already set. This uses credits rather than being free.</Step>
    </Guide>
  </div>
);
