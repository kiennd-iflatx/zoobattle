/**
 * Settings screen (target 07). Pure view built only from the shared kit: no game, sound, storage or network,
 * no own CSS. Texts come from `t`, values from `update(data)`, every change goes out through a callback.
 *
 * createSettingsView({ t, tn, icon, onClose, onSetting, onVolume, onVolumeEnd, onLanguage, onFpv, onAccount })
 *   -> { el, update(data), destroy() }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { info, seg, slider, switchCtl } from '../ui2/controls.js';
import { groups, line, section } from '../ui2/widgets.js';

const VOLUMES = ['master', 'music', 'sfx', 'ambient'];
const VOL_ICON = { master: 'bell', music: 'music', sfx: 'bolt', ambient: 'wave' };
const FLAGS = ['hideOthersBeasts', 'noChallenges', 'muted'];

function percent(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function createSettingsView({ t, icon, onClose, onSetting, onVolume, onVolumeEnd, onLanguage, onFpv, onAccount }) {
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  let last = {};

  /* Language: a pick does not switch at once, the caller asks first; the strip snaps back to the current one. */
  const langData = (d) => ({
    label: t('settings.language'),
    className: 'is-fit',
    value: d.lang || 'auto',
    options: [['auto', t('settings.langAuto')], ...(d.languages || []).map((l) => [l.code, l.name])],
    onChange: (value) => {
      const current = last.lang || 'auto';
      langSeg.update(langData(last));
      if (value !== current) fire(onLanguage, value);
    },
  });
  const langSeg = seg(langData({}));

  const stripWords = {
    quality: [t('settings.quality'), [['low', t('settings.qualityLow')], ['medium', t('settings.qualityMedium')], ['high', t('settings.qualityHigh')]]],
    cutScene: [t('settings.cutScene'), [['full', t('settings.cutFull')], ['short', t('settings.cutShort')], ['off', t('settings.cutOff')]]],
  };
  const stripData = (key, d) => ({
    label: stripWords[key][0],
    value: d[key],
    options: stripWords[key][1],
    onChange: (v) => fire(onSetting, key, v),
  });
  const strips = { quality: seg(stripData('quality', {})), cutScene: seg(stripData('cutScene', {})) };

  const flagLabel = { hideOthersBeasts: t('settings.hideOthersBeasts'), noChallenges: t('settings.noChallenges'), muted: t('settings.mute') };
  const flagData = (key, d) => ({ label: flagLabel[key], checked: !!d[key], onChange: (v) => fire(onSetting, key, v) });
  const flags = {};
  for (const key of FLAGS) flags[key] = switchCtl(flagData(key, {}));

  /* Volumes: data and callbacks use 0..1, the track shows 0..100 in steps of 5. */
  const volLabel = { master: t('settings.master'), music: t('settings.music'), sfx: t('settings.sfx'), ambient: t('settings.ambient') };
  const volData = (key, d) => ({
    label: volLabel[key],
    hideValue: true,
    wide: true,
    icon: pic(VOL_ICON[key]),
    value: percent(d[key]),
    min: 0,
    max: 100,
    step: 5,
    onInput: (v) => fire(onVolume, key, v / 100),
    onChange: (v) => fire(onVolumeEnd, key, v / 100),
  });
  const vols = {};
  for (const key of VOLUMES) vols[key] = slider(volData(key, {}));

  const help = (text, label) => info({ text, label });
  const fpvGo = button(t('settings.fpvGo'), { kind: 'primary', className: 'gp-btn', onClick: () => fire(onFpv) });
  /* No Account button when the build has no accounts (portal): the caller passes no onAccount. */
  const account = typeof onAccount === 'function'
    ? button(t('settings.account'), { kind: 'primary', icon: pic('person'), ui: 'settings-account', onClick: () => fire(onAccount) })
    : null;

  const frame = panel({
    kind: 'full',
    ui: 'settings',
    closeUi: 'settings-close',
    closeClass: 'gp-close',
    title: t('settings.systemTitle'),
    closeLabel: t('settings.close'),
    even: true,
    onClose: () => fire(onClose),
    actions: account ? [account] : [],
    main: groups([
      section({ title: t('settings.language'), body: [langSeg] }),
      section({ title: t('settings.graphics'), body: [
        line({ label: t('settings.quality'), control: strips.quality, fill: true }),
        line({ label: t('settings.cutScene'), control: strips.cutScene, fill: true }),
        line({ label: t('settings.fpv'), control: fpvGo, className: 'st-fpv' }),
        line({ label: t('settings.hideOthersBeasts'), control: flags.hideOthersBeasts, help: help(t('settings.hideOthersBeastsHint'), t('settings.hideOthersBeasts')) }),
      ] }),
    ]),
    side: groups([
      section({ title: t('settings.social'), body: [
        line({ label: t('settings.noChallenges'), control: flags.noChallenges, help: help(t('settings.noChallengesHint'), t('settings.noChallenges')) }),
      ] }),
      section({ title: t('settings.audio'), body: [
        line({ label: t('settings.mute'), control: flags.muted }),
        ...VOLUMES.map((key) => vols[key]),
      ] }),
    ]),
  });

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    last = d;
    langSeg.update(langData(d));
    for (const key of Object.keys(strips)) strips[key].update(stripData(key, d));
    for (const key of FLAGS) flags[key].update(flagData(key, d));
    for (const key of VOLUMES) vols[key].update(volData(key, d));
  }

  return { el: frame.el, update, destroy: () => frame.destroy() };
}
