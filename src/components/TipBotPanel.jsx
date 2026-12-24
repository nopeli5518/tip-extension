import React, { useEffect, useMemo, useState, useRef } from 'react';

const emptySettings = {
  confirmTips: true,
  numberTipEnabled: true,
  maxTip: 0,
  limit: 0,
  rateLimit: 0,
  random: { enabled: false, min: 1, max: 100 },
  guessGame: { enabled: false, target: 0, guesses: 0 },
  regexTip: { enabled: false, pattern: '', perMatch: 1, rules: [] },
  buy: { enabled: false, limit: 0, minPackage: -1, maxPackage: -1 },
};

function send(type, payload = undefined, extra = {}) {
  window.postMessage({ source: 'tip-bot-ui', type, payload, ...extra }, '*');
}

function asField(value) {
  return value === undefined || value === null ? '' : String(value);
}

function normalizeStatus(status) {
  const settings = status?.settings || emptySettings;
  return {
    settingsReady: !!status?.settingsReady,
    settingsError: !!status?.settingsError,
    settings: {
      ...emptySettings,
      ...settings,
      random: { ...emptySettings.random, ...(settings.random || {}) },
      guessGame: { ...emptySettings.guessGame, ...(settings.guessGame || {}) },
      regexTip: { ...emptySettings.regexTip, ...(settings.regexTip || {}) },
      buy: { ...emptySettings.buy, ...(settings.buy || {}) },
    },
    currentlyTipped: status?.currentlyTipped || 0,
    currentlyBought: status?.currentlyBought || 0,
    tokensInLastMinute: status?.tokensInLastMinute || 0,
    availableToTip: status?.availableToTip ?? null,
    repeatActive: !!status?.repeatActive,
    buyAvailable: Array.isArray(status?.buyAvailable) ? status.buyAvailable : [],
    spending: status?.spending || { today: 0, period: 0, total: 0, recentDays: [] },
    spendingLoading: !!status?.spendingLoading,
  };
}

function toDraft(settings) {
  return {
    confirmTips: settings.confirmTips !== false,
    numberTipEnabled: settings.numberTipEnabled !== false,
    maxTip: asField(settings.maxTip),
    limit: asField(settings.limit),
    rateLimit: asField(settings.rateLimit),
    random: {
      enabled: !!settings.random.enabled,
      min: asField(settings.random.min),
      max: asField(settings.random.max),
    },
    guessGame: {
      enabled: !!settings.guessGame.enabled,
      target: asField(settings.guessGame.target),
    },
    regexTip: {
      enabled: !!settings.regexTip.enabled,
      pattern: '',
      perMatch: 1,
      rules: (settings.regexTip.rules || []).map(rule => ({ ...rule, perMatch: asField(rule.perMatch) })),
    },
    buy: {
      enabled: !!settings.buy.enabled,
      limit: asField(settings.buy.limit),
      minPackage: asField(settings.buy.minPackage),
      maxPackage: asField(settings.buy.maxPackage),
    },
  };
}

function Field({ label, value, onChange, width = 'w-20' }) {
  return (
    <label className="flex items-center justify-between gap-3 text-slate-300">
      <span>{label}</span>
      <input
        type="text"
        inputMode="numeric"
        pattern="-?[0-9]*"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${width} appearance-none rounded-lg border border-white/10 bg-slate-950/80 px-2 py-1 text-right font-mono tabular-nums text-slate-100 outline-none ring-cyan-400/40 transition placeholder:text-slate-600 focus:border-cyan-300/50 focus:ring-2`}
      />
    </label>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex items-center justify-between gap-3 text-slate-200">
      <span>{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 rounded-full transition ${checked ? 'bg-cyan-400' : 'bg-slate-700'}`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition ${checked ? 'left-6' : 'left-1'}`}
        />
      </button>
    </label>
  );
}

function Section({ title, children }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 shadow-inner shadow-black/10">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{title}</h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export default function TipBotPanel() {
  const [status, setStatus] = useState(() => normalizeStatus(null));
  const [draft, setDraft] = useState(() => toDraft(emptySettings));
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const revision = useRef(0);
  const inFlight = useRef(false);

  useEffect(() => {
    function onMessage(event) {
      if (event.source !== window || event.data?.source !== 'tip-bot-page' || event.data.type !== 'state') return;
      const nextStatus = normalizeStatus(event.data.payload);
      setStatus(nextStatus);
      if (!dirty) setDraft(toDraft(nextStatus.settings));
    }

    function onKeyDown(event) {
      if (event.key !== 'Enter' || event.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target;
      if (!target?.matches?.('textarea,input[type=text],input:not([type]),[contenteditable=true],[contenteditable=""],[contenteditable=plaintext-only]')) return;
      const value = target.isContentEditable ? target.textContent : target.value;
      if (!/^update\s+limits$/i.test(value?.trim())) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (target.isContentEditable) target.textContent = '';
      else {
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target), 'value')?.set;
        if (setter) setter.call(target, ''); else target.value = '';
      }
      target.dispatchEvent(new Event('input', {bubbles:true}));
      setOpen(true);
      setCollapsed(false);
      requestAnimationFrame(() => {
        const field = document.querySelector('tip-bot-panel')?.shadowRoot?.querySelector('input');
        field?.focus(); field?.select();
      });
    }

    function onToggle() {
      setOpen((value) => !value);
    }

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('message', onMessage);
    window.addEventListener('tip-bot-ui:toggle', onToggle);
    send('state:request');

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('tip-bot-ui:toggle', onToggle);
    };
  }, [dirty]);

  const update = (updater) => {
    if (!status.settingsReady) return;
    revision.current++;
    setSaveError('');
    setDraft((current) => (typeof updater === 'function' ? updater(current) : updater));
    setDirty(true);
    setSaved(false);
  };

  async function save() {
    if (inFlight.current || !status.settingsReady) return;
    const rev = revision.current;
    inFlight.current = true;
    setSaving(true);
    setSaveError('');
    try {
      await globalThis.tipBotSettingsStore.save(draft);
      if (revision.current === rev) { setDirty(false); setSaved(true); }
    } catch (error) {
      setSaveError(String(error.message || error));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!dirty || !status.settingsReady || saving || saveError) return;
    const timer = setTimeout(() => {
      try { globalThis.tipBotSettingsStore.normalize(draft, true); }
      catch (error) { setSaveError(String(error.message || error)); return; }
      save();
    }, 1000);
    return () => clearTimeout(timer);
  }, [draft, dirty, status.settingsReady, saving]);

  const statusLine = useMemo(() => {
    const parts = [
      `Available ${status.availableToTip === null ? 'n/a' : `${status.availableToTip} tk`}`,
      `Tipped ${status.currentlyTipped} tk`,
    ];
    if (status.settings.rateLimit !== -1) parts.push(`${status.tokensInLastMinute}/${status.settings.rateLimit}/min`);
    if (status.repeatActive) parts.push('repeating');
    if (status.settings.guessGame.enabled) parts.push(`guess ${status.settings.guessGame.guesses || 0}/3`);
    return parts.join(' · ');
  }, [status]);

  if (!open) return null;

  return (
    <div className="tip-bot-root fixed right-5 top-20 z-[2147483647] w-[360px] overflow-hidden rounded-3xl border border-white/10 bg-slate-950/95 text-sm text-slate-100 shadow-2xl shadow-black/50 backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-4 py-3">
        <div>
          <div className="text-base font-semibold tracking-tight">Tip Bot</div>
          <div className="text-xs text-slate-400">1.2.9 · Saved regex rules</div>
        </div>
        <div className="flex gap-2">
          <button className="rounded-lg bg-white/10 px-2 py-1 text-slate-300 hover:bg-white/15" onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? '+' : '−'}
          </button>
          <button className="rounded-lg bg-white/10 px-2 py-1 text-slate-300 hover:bg-white/15" onClick={() => setOpen(false)}>
            ×
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="max-h-[calc(100vh-120px)] space-y-3 overflow-y-auto p-4">
          <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/10 p-3 text-xs text-cyan-100">{statusLine}</div>

          {(saveError || status.settingsError) && <p className="text-xs text-rose-300">{saveError || 'Settings unavailable; tipping blocked. Reload the page.'}</p>}
          <Section title="Tipping">
            <Toggle label="Confirm before tipping (resets on reload)" checked={draft.confirmTips} onChange={value => update(d => ({...d, confirmTips:value}))} />
            <Toggle label="Number tips" checked={draft.numberTipEnabled} onChange={(value) => update((d) => ({ ...d, numberTipEnabled: value }))} />
            <Field label="Max tip" value={draft.maxTip} onChange={(value) => update((d) => ({ ...d, maxTip: value }))} />
            <Field label="Limit" value={draft.limit} onChange={(value) => update((d) => ({ ...d, limit: value }))} />
            <Field label="Rate / min" value={draft.rateLimit} onChange={(value) => update((d) => ({ ...d, rateLimit: value }))} />
            <p className="text-xs text-slate-500">Use 0 to block tips; -1 for unlimited. Settings auto-save after edits.</p>
          </Section>

          <Section title="Games">
            <Toggle label="Random" checked={draft.random.enabled} onChange={(value) => update((d) => ({ ...d, random: { ...d.random, enabled: value } }))} />
            <div className="grid grid-cols-2 gap-2">
              <Field label="Min" value={draft.random.min} width="w-16" onChange={(value) => update((d) => ({ ...d, random: { ...d.random, min: value } }))} />
              <Field label="Max" value={draft.random.max} width="w-16" onChange={(value) => update((d) => ({ ...d, random: { ...d.random, max: value } }))} />
            </div>
            <Toggle label="Guess game" checked={draft.guessGame.enabled} onChange={(value) => update((d) => ({ ...d, guessGame: { ...d.guessGame, enabled: value } }))} />
            <Field label="Target" value={draft.guessGame.target} onChange={(value) => update((d) => ({ ...d, guessGame: { ...d.guessGame, target: value } }))} />
            <p className="text-xs text-slate-500">Number PMs become guesses. Hints reply in the PM; exact guesses tip double. Limits apply.</p>
          </Section>

          <Section title="Regular expressions">
            <Toggle label="Regex tipping" checked={draft.regexTip.enabled} onChange={enabled => update(d => ({...d, regexTip:{...d.regexTip, enabled}}))} />
            <p className="tb-rule-hint">Private messages only. First matching enabled rule wins.</p>
            {draft.regexTip.rules.map((rule, index) => {
              const changeRule = patch => update(d => ({...d, regexTip:{...d.regexTip, rules:d.regexTip.rules.map((r,j) => j === index ? {...r,...patch} : r)}}));
              return <div className="tb-rule" key={index}>
                <div className="tb-rule-head"><strong>Rule {index+1}</strong><button type="button" className="tb-remove" aria-label={`Remove rule ${index+1}`} onClick={() => update(d => ({...d,regexTip:{...d.regexTip,rules:d.regexTip.rules.filter((_,j) => j !== index)}}))}>Remove</button></div>
                <Toggle label="Enabled" checked={rule.enabled} onChange={enabled => changeRule({enabled})} />
                <label className="tb-field">Pattern<input value={rule.pattern} onChange={e => changeRule({pattern:e.target.value})} placeholder="Enter a regular expression" spellCheck={false} autoComplete="off" /></label>
                <Field label="Tokens / match" value={rule.perMatch} onChange={perMatch => changeRule({perMatch})} />
                <Toggle label="Ignore case" checked={rule.ignoreCase} onChange={ignoreCase => changeRule({ignoreCase})} />
              </div>;
            })}
            <button type="button" className="tb-add" onClick={() => update(d => ({...d, regexTip:{...d.regexTip,rules:[...d.regexTip.rules,{pattern:'',perMatch:'1',enabled:false,ignoreCase:true}]}}))}>+ Add regular expression</button>
          </Section>

          <Section title="Buying">
            <Toggle label="Allow buying" checked={draft.buy.enabled} onChange={(value) => update((d) => ({ ...d, buy: { ...d.buy, enabled: value } }))} />
            <Field label="Buy limit" value={draft.buy.limit} onChange={(value) => update((d) => ({ ...d, buy: { ...d.buy, limit: value } }))} />
            <Field label="Min package" value={draft.buy.minPackage} onChange={(value) => update((d) => ({ ...d, buy: { ...d.buy, minPackage: value } }))} />
            <Field label="Max package" value={draft.buy.maxPackage} onChange={(value) => update((d) => ({ ...d, buy: { ...d.buy, maxPackage: value } }))} />
            <p className="text-xs text-slate-500">Available: {status.buyAvailable.length ? status.buyAvailable.join(' · ') : 'none'}</p>
            <p className="text-xs text-amber-200">Bought {status.currentlyBought}{status.settings.buy.limit !== -1 ? `/${status.settings.buy.limit}` : ''} tk</p>
          </Section>

          <Section title="Spending">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/[0.04] p-2"><div className="text-xs text-slate-500">Today</div><div className="font-semibold">{status.spending.today}</div></div>
              <div className="rounded-xl bg-white/[0.04] p-2"><div className="text-xs text-slate-500">14 days</div><div className="font-semibold">{status.spending.period}</div></div>
              <div className="rounded-xl bg-white/[0.04] p-2"><div className="text-xs text-slate-500">Tracked</div><div className="font-semibold">{status.spending.total}</div></div>
            </div>
            <div className="max-h-24 overflow-y-auto text-xs text-slate-400">
              {(status.spending.recentDays || []).map((day) => (
                <div key={day.date} className="flex justify-between border-b border-white/5 py-1"><span>{day.date}</span><span>{day.amount} tk</span></div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button className="rounded-xl bg-slate-700 px-3 py-2 font-medium hover:bg-slate-600" onClick={() => send('spending:refresh')}>
                {status.spendingLoading ? 'Loading…' : 'Refresh'}
              </button>
              <button className="rounded-xl bg-slate-800 px-3 py-2 font-medium hover:bg-slate-700" onClick={() => send('spending:refresh', undefined, { full: true })}>
                Rebuild
              </button>
            </div>
          </Section>

          <div className="sticky bottom-0 grid grid-cols-2 gap-2 bg-slate-950/95 pt-2">
            <button
              className="rounded-2xl bg-cyan-400 px-4 py-3 font-semibold text-slate-950 shadow-lg shadow-cyan-950/40 hover:bg-cyan-300 disabled:opacity-60"
              disabled={!status.settingsReady || saving || !dirty}
              onClick={save}
            >
              {!status.settingsReady ? 'Loading…' : saving ? 'Saving…' : saveError ? 'Retry save' : dirty ? 'Save now' : saved ? 'Saved ✓' : 'Settings saved'}
            </button>
            <button className="rounded-2xl bg-rose-500 px-4 py-3 font-semibold text-white hover:bg-rose-400" onClick={() => send('repeat:stop')}>
              Stop repeat
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
