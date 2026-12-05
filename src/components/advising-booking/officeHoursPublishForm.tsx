import { useId, useState, type FormEvent } from "react";
import SectionHeading from "@/components/shared/sectionHeading";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import TextField from "@/components/ui/textField";
import { cairoDateString, pickDefaultTerm } from "@/utils/termDates";
import type { PublishSlot, Term } from "./officeHoursApi";

type Props = {
  terms: Term[];
  busy: boolean;
  publishing: boolean;
  onPublish: (input: PublishSlot) => Promise<boolean>;
};

export default function OfficeHoursPublishForm({ terms, busy, publishing, onPublish }: Props) {
  const heading = useId();
  const [pickedTermId, setPickedTermId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [frequency, setFrequency] = useState("once");
  const [repeatUntil, setRepeatUntil] = useState("");
  const [formError, setFormError] = useState("");
  const today = cairoDateString(new Date());
  const eligibleTerms = terms.filter(({ end }) => !end || end.slice(0, 10) >= today);
  const fallback = pickDefaultTerm(
    eligibleTerms.map((term) => ({ ...term, termStart: term.start, termEnd: term.end })),
  );
  const term = eligibleTerms.find(({ id }) => id === pickedTermId) ?? fallback;
  const minimumDate = [term?.start?.slice(0, 10) ?? "", today].sort().at(-1) ?? today;
  const maximumDate = term?.end?.slice(0, 10);
  const weekly = frequency === "weekly";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!term || busy) return;
    if (!date || date < minimumDate || (maximumDate && date > maximumDate) || !time) {
      setFormError("Choose a date in the selected term and enter a time.");
      return;
    }
    if (weekly && (!repeatUntil || repeatUntil < date || (maximumDate && repeatUntil > maximumDate))) {
      setFormError("Choose an end date on or after the first slot and within the selected term.");
      return;
    }
    setFormError("");
    if (await onPublish({ termId: term.id, date, time, ...(weekly ? { repeatUntil } : {}) })) {
      setDate("");
      setTime("");
      setRepeatUntil("");
    }
  }

  return (
    <section aria-labelledby={heading} className="space-y-4">
      <SectionHeading id={heading} title="Publish availability" />
      {term ? (
        <form onSubmit={submit} className="space-y-4 rounded-lg border border-hairline bg-canvas p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DropDown
              label="Academic term"
              options={eligibleTerms.map(({ id, label }) => ({ value: id, label }))}
              value={term.id}
              onChange={({ target }) => {
                setPickedTermId(target.value);
                setDate("");
                setRepeatUntil("");
                setFormError("");
              }}
              disabled={busy}
            />
            <TextField
              label={weekly ? "First date" : "Date"}
              type="date"
              min={minimumDate}
              max={maximumDate}
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setFormError("");
              }}
              disabled={busy}
              required
            />
            <TextField
              label="Start time (Cairo)"
              type="time"
              step={1800}
              helperText="30-minute slots start on the hour or half-hour."
              value={time}
              onChange={(event) => {
                setTime(event.target.value);
                setFormError("");
              }}
              disabled={busy}
              required
            />
            <DropDown
              label="Repeat"
              options={[{ value: "once", label: "Does not repeat" }, { value: "weekly", label: "Weekly" }]}
              pinnedValues={["once", "weekly"]}
              value={frequency}
              onChange={({ target }) => {
                setFrequency(target.value);
                setFormError("");
              }}
              disabled={busy}
            />
          </div>
          {weekly ? (
            <div className="max-w-xs">
              <TextField
                label="Repeat until"
                type="date"
                min={date || minimumDate}
                max={maximumDate}
                value={repeatUntil}
                onChange={(event) => {
                  setRepeatUntil(event.target.value);
                  setFormError("");
                }}
                helperText="Slots repeat on the same weekday up to this date."
                disabled={busy}
                required
              />
            </div>
          ) : null}
          {formError ? <p role="alert" className="text-sm text-error">{formError}</p> : null}
          <CreateSomethingButton type="submit" isLoading={publishing} disabled={busy} label="Publish availability" />
        </form>
      ) : (
        <EmptyState title="No term is available for publishing">
          Check back when a current or upcoming academic term is configured.
        </EmptyState>
      )}
    </section>
  );
}
