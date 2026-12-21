import { PageHeader } from "../os/PageHeader";
import { NameTable } from "./Watchlist";

export const Banned = () => (
  <div className="space-y-8">
    <PageHeader eyebrow="vanity" title="Banned / held">
      These vanities show as free, but the server that owned them no longer exists — it was banned or deleted, so Discord is holding the name. They're skipped and won't alert you. They get re-checked every few hours (you can change how often in Settings), and if one gets taken or released you'll see it here.
    </PageHeader>
    <NameTable status="banned" title="~/vanity/banned" testId="banned-table" lockStatus />
  </div>
);
