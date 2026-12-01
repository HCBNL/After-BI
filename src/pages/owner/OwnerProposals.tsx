/**
 * The proposal engine.
 *
 * Fill in the school, the address, the prices and a few sentences; get the
 * same three-page proposal GetSchool sends by hand, with the fixed header,
 * footer and signature. Nothing is saved: the form lives on this screen and
 * the PDF is downloaded.
 *
 * Every free-text box has a character limit, and the builder also checks the
 * finished layout. If anything would run into the footer, the screen names
 * the page and the part so it can be shortened; the document never grows a
 * fourth page.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useMemo, useState } from "react";
import { Download, Eye, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  Alert,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  SegmentedControl,
  Select,
  Textarea,
  useToast,
} from "@/components/ui";
import { Loading } from "@/components/brand/Loader";
import { useAsync } from "@/hooks/useAsync";
import { getPricing } from "@/lib/pricing";
import { saveFile } from "@/lib/download";
import {
  buildProposal,
  proposalFilename,
  DEFAULT_ADDRESSEE,
  DEFAULT_OUTCOMES,
  DEFAULT_SUMMARY,
  LIMITS,
  TIMELINE,
  type ProposalInput,
  type ProposalPlan,
} from "@/lib/proposalPdf";

type Form = ProposalInput;

const today = () => new Date().toLocaleDateString("en-CA");

/** "Crestfort International Schools" → "CIS". */
function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter((w) => /^[A-Za-z]/.test(w))
      .map((w) => w[0].toUpperCase())
      .join("")
      .slice(0, 5) || "SCH"
  );
}

function Counter({ value, max }: { value: string; max: number }) {
  const near = value.length > max * 0.9;
  return (
    <span
      className={
        near ? "font-semibold text-gold-700 dark:text-gold-300" : "text-muted"
      }
    >
      {value.length}/{max}
    </span>
  );
}

/**
 * The three cards before the Pricing screen has loaded, and the prices the
 * proposal falls back to if it never does.
 *
 * These are the figures to change when the offer changes — they are what a
 * new proposal opens with, and most go out without the prices being touched.
 */
function blankPlans(): [ProposalPlan, ProposalPlan, ProposalPlan] {
  return [
    {
      name: "Starter",
      tagline: "For a school getting started",
      price: 1000,
      was: 1500,
      allowance: "100 GetSchool AI credits a month",
    },
    {
      name: "Standard",
      tagline: "The one most schools choose",
      price: 2500,
      was: 3500,
      allowance: "400 GetSchool AI credits a month",
      popular: true,
      badge: "Most popular",
    },
    {
      name: "Premium",
      tagline: "For a larger, multi-campus school",
      price: 4000,
      was: 5500,
      allowance: "Unlimited GetSchool AI credits",
      verified: true,
      badge: "Best offer",
    },
  ];
}

function ProposalDoc() {
  const t = useT();
  const toast = useToast();
  const { data: pricing, loading } = useAsync(getPricing, [], {
    handleError: true,
  });
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState<"preview" | "download" | null>(null);
  const [overflow, setOverflow] = useState<string[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  /* Start the form from the Pricing screen once it has loaded. */
  useEffect(() => {
    if (form || loading) return;
    const plans = blankPlans();
    (pricing?.plans ?? []).slice(0, 3).forEach((plan, i) => {
      plans[i] = {
        name: plan.name,
        tagline: plan.tagline ?? "",
        price: plan.perStudentPerTerm,
        /* Not taken from the Pricing screen: the struck price and the
           allowance line are this proposal's own, set here. */
        was: blankPlans()[i].was,
        allowance: blankPlans()[i].allowance,
        badge: plan.badge,
        popular: plan.popular,
        verified: plan.verified,
      };
    });
    const base = { plans, primary: 1 };
    setForm({
      reference: `GS/${new Date().getFullYear()}/001`,
      date: today(),
      addressee: DEFAULT_ADDRESSEE,
      schoolName: "",
      shortName: "",
      address: ["", "", ""],
      introExtra: "",
      ...base,
      goLive: "1 to 2 weeks",
      summary: DEFAULT_SUMMARY,
      basis: "term",
      outcomes: [...DEFAULT_OUTCOMES],
    });
  }, [form, loading, pricing]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const set = (patch: Partial<Form>) =>
    setForm((f) => (f ? { ...f, ...patch } : f));
  const setPlan = (i: number, patch: Partial<ProposalPlan>) =>
    setForm((f) => {
      if (!f) return f;
      const plans = [...f.plans] as Form["plans"];
      plans[i] = { ...plans[i], ...patch };
      return { ...f, plans };
    });

  const missing = useMemo(() => {
    if (!form) return [];
    const out: string[] = [];
    if (!form.schoolName.trim()) out.push("the school’s name");
    if (!form.reference.trim()) out.push("the reference");
    if (form.plans.some((p) => !p.price)) out.push("a price for every plan");
    return out;
  }, [form]);

  if (loading || !form) {
    return (
      <>
        <PageHeader title={t('Proposals')} />
        <Loading label={t('Fetching your prices')} />
      </>
    );
  }

  const generate = async (mode: "preview" | "download") => {
    if (missing.length) {
      toast.error(t('Not ready yet'), `Add ${missing.join(", ")}.`);
      return;
    }
    setBusy(mode);
    try {
      const input: Form = {
        ...form,
        shortName:
          form.shortName.trim() || form.schoolName.trim().split(/\s+/)[0],
      };
      const { doc, overflow: over } = await buildProposal(input);
      setOverflow(over);
      /*
        THE DOCUMENT IS ALWAYS PRODUCED.

        This used to stop here: a page that ran a few points long threw the
        finished PDF away and left the sender with an error and nothing to
        send. The builder has never agreed with that — it reports an overrun
        rather than throwing precisely so the caller can hand the file over
        anyway — and the sender's own complaint was the obvious one: they
        wanted to look at the proposal, not be told to delete words from it.

        The builder now shrinks a cell, a description or a whole page to fit
        before it reports anything at all, so an overrun here means a page
        that is genuinely overloaded. That is worth a word, not a refusal.
      */
      if (over.length) {
        toast.warning(
          t('Produced, but one page is tight'),
          t('The pages listed on the screen are very full.'),
        );
      }
      const blob = doc.output("blob");
      if (mode === "preview") {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(URL.createObjectURL(blob));
      } else {
        await saveFile(proposalFilename(form.schoolName), blob);
      }
    } catch (error) {
      toast.error(
        t('Could not build the proposal'),
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setBusy(null);
    }
  };

  const planOptions = form.plans.map((p, i) => (
    <option key={i} value={i}>
      {p.name}
    </option>
  ));

  return (
    <>
      <PageHeader
        title={t('Proposals')}
        actions={
          <>
            <Button
              variant="outline"
              icon={<Eye size={16} />}
              loading={busy === "preview"}
              onClick={() => void generate("preview")}
            >
              {t('Preview')}
            </Button>
            <Button
              icon={<Download size={16} />}
              loading={busy === "download"}
              onClick={() => void generate("download")}
            >
              {t('Download PDF')}
            </Button>
          </>
        }
      />

      {/*
        THE ONLY THING THAT MAKES THIS TWO DOCUMENTS.

        Above the form rather than inside it, because it is not a field on
        the proposal — it decides which of the two editions is being filled
        in, and every price typed below is read in the unit chosen here.
        Switching it does not convert anything: ₦3,000 stays ₦3,000 and
        changes from a term to a session, which is what someone who
        mis-set it wants, and the figure is in plain sight either way.
      */}
      <div className="mb-4">
        <SegmentedControl
          value={form.basis}
          onChange={(next) => set({ basis: next as Form["basis"] })}
          options={[
            { value: "term", label: t('Priced per term') },
            { value: "session", label: t('Priced per session') },
          ]}
        />
      </div>

      <div className="space-y-5">
        {/*
          A note, not a barrier.

          The PDF is produced either way now, and the builder shrinks the type
          before it says anything at all — so this means a page is genuinely
          overloaded and will look cramped, not that the sender has to delete
          something before they are allowed a document.
        */}
        {overflow.length > 0 && (
          <Alert tone="warning" title={t('One page is very full')}>
            {`${overflow.join("; ")}. The proposal is still produced — shorten these only if you would rather it was not so tight.`}
          </Alert>
        )}

        {/* ------------------------------------------------------- letter */}
        <Card>
          <CardHeader
            title={t('The school')}
            subtitle={t('Page 1: the address block and the greeting.')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('School name')} required>
              <Input
                value={form.schoolName}
                maxLength={LIMITS.schoolName}
                onChange={(e) => {
                  const schoolName = e.target.value;
                  const patch: Partial<Form> = { schoolName };
                  if (
                    /^GS\/\d{4}\/001$/.test(form.reference) ||
                    /^GS\/[A-Z]{1,5}\/\d{4}\/001$/.test(form.reference)
                  ) {
                    patch.reference = `GS/${initials(schoolName)}/${new Date().getFullYear()}/001`;
                  }
                  set(patch);
                }}
                placeholder={t('Crestfort International Schools')}
              />
            </Field>
            <Field
              label={t('Short name')}
              hint={t('How the letter calls the school mid-sentence. Left empty, the first word is used.')}
            >
              <Input
                value={form.shortName}
                maxLength={LIMITS.shortName}
                onChange={(e) => set({ shortName: e.target.value })}
                placeholder={t('Crestfort')}
              />
            </Field>
            <Field label={t('Addressed to')}>
              <Input
                value={form.addressee}
                maxLength={LIMITS.addressee}
                onChange={(e) => set({ addressee: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('Our ref')}>
                <Input
                  value={form.reference}
                  maxLength={LIMITS.reference}
                  onChange={(e) => set({ reference: e.target.value })}
                />
              </Field>
              <Field label={t('Date')}>
                <Input
                  type="date"
                  value={form.date}
                  onChange={(e) => set({ date: e.target.value })}
                />
              </Field>
            </div>
            {form.address.map((line, i) => (
              <Field key={i} label={`Address line ${i + 1}`}>
                <Input
                  value={line}
                  maxLength={LIMITS.addressLine}
                  onChange={(e) => {
                    const address = [...form.address];
                    address[i] = e.target.value;
                    set({ address });
                  }}
                  placeholder={
                    ["New GRA, Port Harcourt", "Rivers State", ""][i]
                  }
                />
              </Field>
            ))}
          </div>
          <Field
            className="mt-4"
            label={t('End of the introduction (optional)')}
            hint={t('Replaces “accessible on phone, tablet and computer”, e.g. configured for your Infant, Junior and College sections across both campuses.')}
          >
            <Textarea
              rows={2}
              value={form.introExtra}
              maxLength={LIMITS.introExtra}
              onChange={(e) => set({ introExtra: e.target.value })}
            />
            <p className="mt-1 text-right text-[12px]">
              <Counter value={form.introExtra} max={LIMITS.introExtra} />
            </p>
          </Field>
        </Card>

        {/* ------------------------------------------------ recommendation */}
        <Card>
          <CardHeader
            title={t('What you recommend')}
            subtitle={t('Drives the glance table, the summary and the cost table.')}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label={t('Recommended plan')}
              hint={t('Named in the glance table and the summary. Every plan still appears on the price cards.')}
            >
              <Select
                value={form.primary}
                onChange={(e) => set({ primary: Number(e.target.value) })}
              >
                {planOptions}
              </Select>
            </Field>
            <Field label={t('Time to go live')}>
              <Input
                value={form.goLive}
                maxLength={LIMITS.goLive}
                onChange={(e) => set({ goLive: e.target.value })}
              />
            </Field>
          </div>

          <Field
            className="mt-4"
            label={t('Executive summary')}
            hint={t('Wrap words in **double asterisks** to make them bold. A blank line starts a new paragraph.')}
          >
            <Textarea
              rows={6}
              value={form.summary}
              maxLength={LIMITS.summary}
              onChange={(e) => set({ summary: e.target.value })}
            />
            <p className="mt-1 flex justify-between text-[12px]">
              <button
                type="button"
                className="inline-flex items-center gap-1 font-semibold text-secondary hover:text-primary"
                onClick={() => set({ summary: DEFAULT_SUMMARY })}
              >
                <RotateCcw size={12} aria-hidden /> {t('Standard wording')}
              </button>
              <Counter value={form.summary} max={LIMITS.summary} />
            </p>
          </Field>
        </Card>

        {/* ---------------------------------------------------------- plans */}
        <Card>
          <CardHeader
            title={t('The three price cards')}
            subtitle={t('Filled in from your Pricing screen. Changes here apply to this proposal only.')}
          />
          <div className="grid gap-5 lg:grid-cols-3">
            {form.plans.map((plan, i) => (
              <div
                key={i}
                className="space-y-3 rounded-2xl border border-hairline p-4"
              >
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('Name')}>
                    <Input
                      value={plan.name}
                      maxLength={16}
                      onChange={(e) => setPlan(i, { name: e.target.value })}
                    />
                  </Field>
                  <Field
                    label={
                      form.basis === "session"
                        ? "₦ per pupil, a session"
                        : "₦ per pupil, a term"
                    }
                  >
                    <Input
                      type="number"
                      min={0}
                      value={plan.price}
                      onChange={(e) =>
                        setPlan(i, { price: Number(e.target.value) || 0 })
                      }
                    />
                  </Field>
                </div>
                <Field
                  label={t('Was (₦, optional)')}
                  hint={t('Struck through above the price. Leave at 0 to show no discount.')}
                >
                  <Input
                    type="number"
                    min={0}
                    value={plan.was ?? 0}
                    onChange={(e) =>
                      setPlan(i, { was: Number(e.target.value) || 0 })
                    }
                  />
                </Field>
                <Field
                  label={t('Who it is for')}
                  hint={t('One short line under the name. Not a feature list.')}
                >
                  <Input
                    value={plan.tagline}
                    maxLength={LIMITS.tagline}
                    onChange={(e) => setPlan(i, { tagline: e.target.value })}
                  />
                </Field>
                <Field
                  label={t('Allowance line')}
                  hint={t('The one line of substance on the card. Leave empty to show none.')}
                >
                  <Input
                    value={plan.allowance ?? ""}
                    maxLength={LIMITS.allowance}
                    onChange={(e) => setPlan(i, { allowance: e.target.value })}
                  />
                </Field>
              </div>
            ))}
          </div>
        </Card>

        {/* ------------------------------------------------------- timeline */}
        <Card>
          <CardHeader
            title={t('What we do for you')}
            subtitle={t('Page 3: the one-to-two-week schedule.')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {TIMELINE.map(([week, activity], i) => (
              <Field key={week} label={`${week}: ${activity}`}>
                <Input
                  value={form.outcomes[i]}
                  maxLength={LIMITS.outcome}
                  onChange={(e) => {
                    const outcomes = [...form.outcomes] as Form["outcomes"];
                    outcomes[i] = e.target.value;
                    set({ outcomes });
                  }}
                />
              </Field>
            ))}
          </div>
        </Card>

        {previewUrl && (
          <Card>
            <CardHeader title={t('Preview')} />
            <iframe
              title={t('Proposal preview')}
              src={previewUrl}
              className="h-[80vh] w-full rounded-xl border border-hairline bg-white"
            />
          </Card>
        )}
      </div>
    </>
  );
}

/* ================================================================= screen === */

/**
 * One proposal, in two editions.
 *
 * There were four templates on this screen — a price-focused letter, a
 * value-focused four-pager, a negotiated-terms one-pager and the partner
 * invitation — and keeping four documents truthful at once was the problem.
 * A price changed in one, a fee was dropped from another, and whichever one
 * went out last was the one the school quoted back. Four templates is four
 * chances to send the wrong number.
 *
 * So there is one document now. The only thing that varies is whether the
 * prices on it are quoted per term or per session, which is a real
 * difference between two schools and not a different letter: the same
 * sections, the same wording, the same signature, with the unit changed
 * under the figures and in the line above the cards.
 */
export default function OwnerProposals() {
  return <ProposalDoc />;
}
