import type { LedgerEntry } from "../ui/ledger-log";
import { canonLabelMarkup } from "../ui/canon-labels";
import type { Character } from "../convo/characters/character-repository";
import { PROFILE_FIELDS, parseCharacterProfile, type ProfileField } from "../convo/engine/profile-parser";
import { renderLoreLibrary } from "../world-archive/lore-library";
import { renderExpeditionInterface } from "../offline-game/expedition-interface";

const PROFILE_FIELD_GROUPS = [
  { title: "PROFIL KARAKTER", fields: PROFILE_FIELDS.slice(0, 13) },
  { title: "INV & KEUANGAN", fields: PROFILE_FIELDS.slice(13, 16) },
  { title: "TEKNIK & TUJUAN", fields: PROFILE_FIELDS.slice(16, 18) }
] as const;

export type ScreenId = "home" | "gameplay" | "offline-game" | "character" | "inventory" | "map" | "journal" | "settings";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char] ?? char);
}

function registryProfileMarkup(character: Character): string {
  if (!character.profileMarkdown) return "";
  const parsed = parseCharacterProfile(character.profileMarkdown);
  const fields = parsed.valid ? parsed.profile.fields : null;
  const read = (label: ProfileField): string => {
    if (fields) return fields[label] || "Belum tercatat";
    const line = character.profileMarkdown?.split(/\r?\n/).find(item => item.trimStart().startsWith("- **" + label + ":**"));
    return line?.replace(/^\s*-\s*\*\*[^*]+:\*\*\s*/, "").trim() || "Belum tercatat";
  };
  const display = (value: string) => value
    .split(String.fromCharCode(96, 96)).join("")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1");
  const groups = PROFILE_FIELD_GROUPS.map(group =>
    '<section class="registry-profile-group"><h4>' + group.title + '</h4><dl>' +
    group.fields.map(label => "<dt>" + escapeHtml(label) + "</dt><dd>" + escapeHtml(display(read(label))) + "</dd>").join("") +
    '</dl></section>'
  ).join("");
  const warning = parsed.valid ? "" : '<p class="registry-profile-warning">Profil belum lengkap atau formatnya tidak sesuai: ' + escapeHtml(parsed.errors.join(" ")) + '</p>';
  return '<details class="registry-profile"><summary>FULL CHARACTER PROFILE · players.md · 18 FIELDS</summary>' + warning + groups + '</details>';
}
function characterView(characters: Character[], registryStatus: string): string {
  const cards = characters.length
    ? characters.map(character => `<article class="character-card"><div class="record-top"><span>${escapeHtml(character.origin)}</span><span class="record-status">${character.registryPath ? "PINNED PROFILE" : character.awakened ? "AWAKENED" : "NOT AWAKENED"}</span></div><h3>${escapeHtml(character.name)}</h3><p class="muted">Age ${character.age ? character.age : "—"} · ${canonLabelMarkup("spirit-realm", character.realm)}${character.registryPath ? "" : " · Cultivation " + character.cultivationLevel}</p><p class="muted">${escapeHtml(character.background || "No background recorded.")}</p>${character.registryPath ? `<span class="record-status">REGISTERED · players.md</span>${registryProfileMarkup(character)}` : `<button class="text-button danger" data-delete-character="${escapeHtml(character.id)}">Delete character</button>`}</article>`).join("")
    : `<div class="empty-state compact"><h3>No character yet</h3><p>Create your first adventurer using the form above.</p></div>`;
  return `<div class="page-heading"><p class="eyebrow">YOUR IDENTITY</p><h2>Character</h2><p class="muted">Create a local character, or refresh the official players.md registry below to select a registered character.</p></div>
  <form id="character-form" class="record-card character-form">
    <div class="record-top"><span>NEW CHARACTER</span><span class="record-status">MORTAL / NOT AWAKENED</span></div>
    <label for="character-name">Character name</label><input id="character-name" name="name" maxlength="40" minlength="2" placeholder="Enter a name" required />
    <label for="character-age">Age</label><input id="character-age" name="age" type="number" min="1" max="120" value="14" required />
    <label for="character-origin">Starting region</label><select id="character-origin" name="origin" required><option>Golden Dragon Empire</option><option>Tianhai Yunzhou</option><option>Beiming Gu</option></select>
    <label for="character-background">Background <span class="optional">(optional)</span></label><textarea id="character-background" name="background" rows="3" maxlength="500" placeholder="A short description of your character…"></textarea>
    <p id="character-error" class="form-message" aria-live="polite"></p>
    <button class="action-button" type="submit">Create character <span>↗</span></button>
  </form>
  <section class="section-block"><div class="section-heading"><span>PLAYER REGISTRY · players.md</span><button class="text-button" type="button" data-refresh-players>↻ Refresh players</button></div><p class="muted" id="player-registry-status">${escapeHtml(registryStatus)}</p><div class="section-heading"><span>YOUR CHARACTERS</span><small>${characters.length} AVAILABLE</small></div><div class="character-list">${cards}</div></section>`;
}


function ledgerLogMarkup(entries: LedgerEntry[]): string {
  if (!entries.length) return '<div class="empty-state compact"><h3>No ledger entries yet</h3><p>Only verified changes to character state will appear here. GM narration alone never changes your records.</p></div>';
  return '<ol class="ledger-log-list">' + [...entries].reverse().map(entry => `
    <li class="ledger-log-entry tone-${entry.tone}">
      <div class="ledger-log-meta"><span>${escapeHtml(entry.title)}</span><time datetime="${escapeHtml(entry.createdAt)}">${escapeHtml(new Date(entry.createdAt).toLocaleString())}</time></div>
      <strong>${escapeHtml(entry.change)}</strong>
      ${entry.labelCategory && entry.label ? canonLabelMarkup(entry.labelCategory, entry.label, entry.stage) : ""}
      ${entry.before || entry.after ? `<p>${escapeHtml(entry.before ?? "")}${entry.before && entry.after ? " → " : ""}${escapeHtml(entry.after ?? "")}</p>` : ""}
      ${entry.detail ? `<small>${escapeHtml(entry.detail)}</small>` : ""}
    </li>`).join("") + "</ol>";
}

type InventorySnapshot = { inventory: string; assets: string; wallet: string };
function inventoryView(entries: LedgerEntry[], snapshot?: InventorySnapshot): string {
  const walletMatch = snapshot?.wallet.match(/^(\d+)\s*xc\s*\|\s*(\d+)\s*xs\s*\|\s*(\d+)\s*xg\s*\|\s*(\d+)\s*zj\s*\|\s*(\d+)\s*az/i);
  const wallet = walletMatch ? walletMatch.slice(1).map((amount, index) => `<span>${amount} ${["xc","xs","xg","zj","az"][index]}</span>`).join("") : `<span>— xc</span><span>— xs</span><span>— xg</span><span>— zj</span><span>— az</span>`;
  const inventory = snapshot?.inventory || "Belum disinkronkan";
  const assets = snapshot?.assets || "Belum disinkronkan";
  return `<div class="page-heading"><p class="eyebrow">POSSESSIONS & FINANCES</p><h2>Inventory</h2><p class="muted">Items, equipment, structures, and wallet.</p></div>
    <div class="wallet-card"><span class="eyebrow">WALLET · GM REPORTED</span><div class="wallet-values">${wallet}</div><p class="muted">${snapshot ? "Saldo dari panel profil gameplay terakhir · belum disahkan." : "Saldo belum tersedia. Mulai sesi dan tunggu profil karakter dari GM."}</p></div>
    <section class="section-block"><div class="section-heading"><span>INVENTORY</span><small>GM REPORTED</small></div><article class="record-card"><p class="muted">${escapeHtml(inventory)}</p></article></section>
    <section class="section-block"><div class="section-heading"><span>BUILDING ASSETS</span><small>GM REPORTED</small></div><article class="record-card"><p class="muted">${escapeHtml(assets)}</p></article></section>
    <section class="section-block ledger-log-panel"><div class="section-heading"><span>LEDGER LOG</span><small>${entries.length} RECORDED CHANGES</small></div>${ledgerLogMarkup(entries)}</section>`;
}

const views: Record<Exclude<ScreenId, "character" | "offline-game">, string> = {
home:\`<div class="jianghu-home">
  <div class="jianghu-scene" aria-hidden="true">
    <div class="jianghu-stars"></div><div class="jianghu-sun-halo"></div><div class="jianghu-sun"></div><div class="jianghu-sun-rays"></div>
    <svg class="jianghu-bird bird-large" viewBox="0 0 160 55"><path d="M4 30 Q18 15 35 28 Q44 35 54 29 Q70 13 88 25 Q101 32 115 26 Q130 17 148 22 Q130 24 119 34 Q102 42 86 31 Q70 24 58 39 Q42 47 29 35 Q17 25 4 30Z"/></svg>
    <svg class="jianghu-bird bird-mid" viewBox="0 0 160 55"><path d="M4 30 Q18 15 35 28 Q44 35 54 29 Q70 13 88 25 Q101 32 115 26 Q130 17 148 22 Q130 24 119 34 Q102 42 86 31 Q70 24 58 39 Q42 47 29 35 Q17 25 4 30Z"/></svg>
    <svg class="jianghu-bird bird-small" viewBox="0 0 160 55"><path d="M4 30 Q18 15 35 28 Q44 35 54 29 Q70 13 88 25 Q101 32 115 26 Q130 17 148 22 Q130 24 119 34 Q102 42 86 31 Q70 24 58 39 Q42 47 29 35 Q17 25 4 30Z"/></svg>
    <div class="jianghu-ridge ridge-far"><svg viewBox="0 0 1200 300" preserveAspectRatio="none"><path fill="#748780" d="M0 226 70 179 119 192 195 113 257 166 330 78 395 166 466 106 535 171 617 85 692 166 763 100 829 175 908 81 974 156 1044 114 1125 177 1200 123V300H0Z"/><path fill="#293c3d" opacity=".58" d="M0 245 119 192 195 113 257 166 330 78 395 166 466 106 535 171 617 85 692 166 763 100 829 175 908 81 974 156 1044 114 1125 177 1200 123V300H0Z"/></svg></div>
    <div class="jianghu-ridge ridge-mid"><svg viewBox="0 0 1200 300" preserveAspectRatio="none"><path fill="#405750" d="M0 235 85 174 141 193 222 118 277 174 354 84 412 177 490 123 557 188 637 89 709 178 781 110 847 190 922 102 991 167 1071 121 1140 179 1200 150V300H0Z"/><path fill="#9aab9b" opacity=".18" d="m85 174 56 19 81-75 55 56 77-90 58 93 78-54 67 65 80-99 72 89 72-68 66 80 75-88 69 65 80-46 69 58v21H0Z"/><path fill="#142222" opacity=".5" d="M0 235 85 174 141 193 222 118 277 174 354 84 412 177 490 123 557 188 637 89 709 178 781 110 847 190 922 102 991 167 1071 121 1140 179 1200 150V300H0Z"/></svg></div>
    <div class="jianghu-ridge ridge-near"><svg viewBox="0 0 1200 360" preserveAspectRatio="none"><path fill="#172322" d="M0 174 65 146 118 174 180 91 224 145 270 70 319 166 386 111 443 184 505 105 555 160 620 76 680 166 747 112 809 196 876 89 930 153 988 111 1040 182 1101 104 1157 163 1200 140V360H0Z"/><path fill="#71877a" opacity=".26" d="m65 146 53 28 62-83 44 54 46-75 49 96 67-55 57 73 62-79 50 55 65-84 60 90 67-54 62 84 67-107 54 64 58-42 52 71 61-78 56 59 43-23v18H0Z"/><path fill="#0a1112" d="M0 244 112 199 186 232 255 175 326 230 405 185 482 245 556 196 638 242 708 183 780 243 858 194 933 251 1002 192 1084 242 1155 192 1200 219V360H0Z"/></svg></div>
    <div class="jianghu-cloud cloud-a"></div><div class="jianghu-cloud cloud-b"></div><div class="jianghu-cloud cloud-c"></div><div class="jianghu-cloud cloud-d"></div><div class="jianghu-cloud cloud-glow"></div><div class="jianghu-low-mist"></div><div class="jianghu-vignette"></div>
  </div>
  <div class="jianghu-home-content">
    <section class="jianghu-title-stage"><span class="jianghu-side-script">一入江湖 · 岁月催人</span><span class="jianghu-seal">侠</span><p class="jianghu-eyebrow">THE WORLD BEYOND THE GATE</p><h2>江湖</h2><p class="jianghu-subtitle">A PATH WITHOUT END</p></section>
    <div class="jianghu-divider">SELECT YOUR DESTINY</div>
    <section class="jianghu-menu-grid" aria-label="Application menu">
      <button class="jianghu-tile jianghu-game" type="button" data-screen="offline-game"><span class="tile-kicker">山门 · MAIN GATE</span><span class="tile-hanzi">入江湖</span><span class="tile-enter">ENTER THE WORLD <b>↗</b></span></button>
      <details class="jianghu-tile jianghu-daily"><summary><span class="tile-title">Daily Login Lounge</span><span class="tile-meta">每日签到 · DAILY RITUAL</span><span class="tile-glyph">◈</span></summary><div class="daily-lounge-note">DAILY LOUNGE<br><span>Ruang check-in harian. Integrasi hadiah harian belum diaktifkan.</span></div></details>
      <button class="jianghu-tile jianghu-profile" type="button" data-screen="character"><span class="tile-title">Profile for Player</span><span class="tile-meta">侠客名录 · IDENTITY</span><span class="tile-glyph">◈</span></button>
      <button class="jianghu-tile jianghu-wide jianghu-database" type="button" data-screen="map"><span class="tile-glyph">卷</span><span class="tile-copy"><span class="tile-title">Database for Developer</span><span class="tile-meta">万象数据库 · UNIVERSE & LOCAL RECORDS</span></span><span class="tile-arrow">↗</span></button>
      <button class="jianghu-tile jianghu-wide jianghu-settings" type="button" data-screen="settings"><span class="tile-glyph">☯</span><span class="tile-copy"><span class="tile-title">Application Settings</span><span class="tile-meta">系统设置 · PREFERENCES</span></span><span class="tile-arrow">↗</span></button>
    </section>
    <p class="jianghu-footnote">天地为局 · 众生为棋</p>
  </div>
</div>\`,
gameplay:`<section class="world-time-panel" aria-label="Waktu Merzkava Universe">
  <div class="world-time-heading"><span>MERZKAVA · WORLD TIME</span><span class="gm-source">GM REPORTED</span></div>
  <div class="world-time-main"><div class="world-time-era"><small>ERA</small><strong id="session-era"></strong><span>YEAR <b id="session-year"></b></span></div><div class="world-time-clock"><small>WORLD CLOCK</small><strong id="session-clock"></strong><span id="session-cycle"></span></div></div>
  <div class="world-time-details"><span id="session-weekday"></span><span id="session-day"></span><span id="session-season"></span><span id="session-weather"></span></div>
</section>
<section class="conversation-window" aria-label="Conversation">
  <div class="conversation-heading"><span>THE CHRONICLE</span><span>PLAYER SESSION</span></div>
  <div id="conversation-feed" class="conversation-feed" aria-live="polite"><div class="conversation-empty"><span class="conversation-ornament">✧</span><h3>Your story begins here</h3><p>Pilih karakter, lalu mulai sesi baru. Riwayat percakapan tersimpan terpisah untuk setiap karakter.</p></div></div>
  <div class="player-tools"><details class="player-record"><summary>Catatan karakter & status</summary><div id="player-character-record" class="player-record-content">Pilih karakter untuk melihat catatan lokalnya.</div></details><label class="gm-options-toggle"><span>Show GM options</span><select id="gm-options-setting"><option value="no">No</option><option value="yes">Yes</option></select></label></div>
  <form id="gameplay-route-form" class="conversation-composer" data-session-mode="new">
    <div class="composer-topline"><label for="gameplay-character">ACTIVE CHARACTER</label><button class="text-button" type="button" data-refresh-players>↻</button><select id="gameplay-character" name="characterId"><option value="">No character selected</option>{{CHARACTER_OPTIONS}}</select></div>
    <div class="session-actions"><span id="session-status" class="composer-status">Pilih karakter untuk memulai</span><button type="button" class="text-button session-save-button" data-save-session hidden>Save ✧</button></div>
    <div data-session-start><button class="action-button" type="button" data-start-session>Mulai Convo <span>↗</span></button></div>
    <div data-session-compose hidden>
      <label class="composer-label" for="gameplay-action">Aksiku</label>
      <div class="composer-entry-row">
        <textarea id="gameplay-action" name="activity" rows="2" maxlength="1200" enterkeyhint="enter" placeholder="Ceritakan tindakan karaktermu…"></textarea>
        <button id="gameplay-send-action" class="composer-send-button" type="submit" aria-label="Kirim aksi" title="Kirim aksi">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.8 3.1 21.6 11.2 2.8 20.9l2.1-8.1 8.2-1.1-8.2-1.1L2.8 3.1Z" fill="currentColor"/><path d="m4.9 12.8 8.2-1.1" fill="none" stroke="#eee7d6" stroke-width="1.05" stroke-linecap="round"/></svg>
        </button>
      </div>
      <div class="composer-format">
        <button class="composer-format-toggle" type="button" data-format-toggle aria-expanded="false" aria-controls="composer-format-panel">
          <span>FORMAT TEKS</span><span class="composer-format-chevron" aria-hidden="true">▾</span>
        </button>
        <div id="composer-format-panel" class="composer-format-panel" hidden>
          <button type="button" data-action-format="italic" aria-label="Italic" title="Italic"><span>*</span><small>Italic</small></button>
          <button type="button" data-action-format="bold" aria-label="Bold" title="Bold"><span>**</span><small>Bold</small></button>
          <button type="button" data-action-format="code" aria-label="Code" title="Code"><span>&#96;</span><small>Code</small></button>
        </div>
      </div>
    </div>
  </form>
</section>`,
inventory:`<div class="page-heading"><p class="eyebrow">POSSESSIONS & FINANCES</p><h2>Inventory</h2><p class="muted">Items, equipment, structures, and wallet.</p></div><div class="wallet-card"><span class="eyebrow">WALLET</span><div class="wallet-values"><span>xc</span><span>xs</span><span>xg</span><span>zj</span><span>az</span></div><p class="muted">Balances will be calculated and validated by the game engine.</p></div><div class="empty-state compact"><h3>Inventory is empty</h3><p>Items acquired during gameplay will be recorded here.</p></div>`,
map:"",
journal:`<div class="page-heading"><p class="eyebrow">YOUR RECORDED HISTORY</p><h2>Journal</h2><p class="muted">Quests, discoveries, and gameplay events.</p></div><div class="empty-state"><span class="empty-symbol">⌁</span><h3>No entries yet</h3><p>Verified events and important story moments will be recorded here.</p></div>`,
settings:`<div class="page-heading"><p class="eyebrow">PERSONAL COMMAND DECK</p><h2>Settings</h2><p class="muted">Atur pengalaman aplikasi dan kelola koneksi ke dunia Merzkava secara terpisah.</p></div><section class="section-block preference-panel"><div class="section-heading"><span>APPEARANCE</span><small>DISPLAY MODE</small></div><p class="muted">The Academy Obsidian theme is the default command-hall palette. Parchment mode switches to a warmer, light reading surface.</p><div class="preference-choice" role="group" aria-label="Appearance"><button type="button" data-theme-mode="light" aria-pressed="true">☼ &nbsp; Parchment Light</button><button type="button" data-theme-mode="dark" aria-pressed="false">☾ &nbsp; Academy Obsidian</button></div>
<section class="narrative-wallpaper-settings" aria-label="Narrative wallpapers">
  <div class="wallpaper-settings-heading"><span>BUILT-IN DOODLE COLLECTION</span><small>REPEATING PATTERNS · LOCAL ONLY</small></div>
  <details class="wallpaper-setting-group wallpaper-dropdown" data-wallpaper-dropdown="convo">
    <summary class="wallpaper-dropdown-heading"><span class="wallpaper-heading-mark" aria-hidden="true">⌑</span><span class="wallpaper-heading-copy"><strong>Convo Pattern</strong><small>CHAT NARRATIVE BACKGROUND</small></span><span class="wallpaper-current-label" data-wallpaper-current="convo"></span><span class="wallpaper-dropdown-arrow" aria-hidden="true"><svg viewBox="0 0 28 38" focusable="false"><path d="M14 2.5c-1.7 3-4.1 4.1-7.2 4.4 1.4 1.5 3.4 2.1 5.8 2.2M14 2.5c1.7 3 4.1 4.1 7.2 4.4-1.4 1.5-3.4 2.1-5.8 2.2M14 9.2v14.1m-4.1-8.1 4.1-3.7 4.1 3.7M8.5 22.5 14 35l5.5-12.5-5.5 3.1-5.5-3.1Z" /><path d="M10.8 19.1 14 17l3.2 2.1M11.2 6.8l2.8 1.8 2.8-1.8" /><circle cx="14" cy="20.5" r="1.1" /></svg></span></summary>
    <div class="wallpaper-dropdown-panel"><div class="wallpaper-choice-grid">
      <button type="button" class="wallpaper-choice" data-wallpaper-select="convo" data-wallpaper-value="astral" aria-pressed="true"><span class="wallpaper-preview preview-astral"></span><span>Celestial Fieldnotes</span></button>
      <button type="button" class="wallpaper-choice" data-wallpaper-select="convo" data-wallpaper-value="scholar" aria-pressed="false"><span class="wallpaper-preview preview-scholar"></span><span>Arcanist Notebook</span></button>
      <button type="button" class="wallpaper-choice" data-wallpaper-select="convo" data-wallpaper-value="imperial" aria-pressed="false"><span class="wallpaper-preview preview-imperial"></span><span>Explorer's Records</span></button>
      <button type="button" class="wallpaper-choice" data-wallpaper-select="convo" data-wallpaper-value="arcanist" aria-pressed="false"><span class="wallpaper-preview preview-arcanist"></span><span>Bestiary Sketchbook</span></button>
    </div></div>
  </details>
  <details class="wallpaper-setting-group wallpaper-dropdown" data-wallpaper-dropdown="eternal">
    <summary class="wallpaper-dropdown-heading"><span class="wallpaper-heading-mark" aria-hidden="true">✧</span><span class="wallpaper-heading-copy"><strong>Eternal Path Pattern</strong><small>EXPEDITION NARRATIVE BACKGROUND</small></span><span class="wallpaper-current-label" data-wallpaper-current="eternal"></span><span class="wallpaper-dropdown-arrow" aria-hidden="true"><svg viewBox="0 0 28 38" focusable="false"><path d="M14 2.5c-1.7 3-4.1 4.1-7.2 4.4 1.4 1.5 3.4 2.1 5.8 2.2M14 2.5c1.7 3 4.1 4.1 7.2 4.4-1.4 1.5-3.4 2.1-5.8 2.2M14 9.2v14.1m-4.1-8.1 4.1-3.7 4.1 3.7M8.5 22.5 14 35l5.5-12.5-5.5 3.1-5.5-3.1Z" /><path d="M10.8 19.1 14 17l3.2 2.1M11.2 6.8l2.8 1.8 2.8-1.8" /><circle cx="14" cy="20.5" r="1.1" /></svg></span></summary>
    <div class="wallpaper-dropdown-panel"><div class="wallpaper-choice-grid">
      <button type="button" class="wallpaper-choice" data-wallpaper-select="eternal" data-wallpaper-value="spirit" aria-pressed="true"><span class="wallpaper-preview preview-spirit"></span><span>Pilgrim's Route</span></button>
      <button type="button" class="wallpaper-choice" data-wallpaper-select="eternal" data-wallpaper-value="clouds" aria-pressed="false"><span class="wallpaper-preview preview-clouds"></span><span>Sea of Forgotten Ages</span></button>
      <button type="button" class="wallpaper-choice" data-wallpaper-select="eternal" data-wallpaper-value="echoes" aria-pressed="false"><span class="wallpaper-preview preview-echoes"></span><span>Mythic Beasts</span></button>
      <button type="button" class="wallpaper-choice" data-wallpaper-select="eternal" data-wallpaper-value="tower" aria-pressed="false"><span class="wallpaper-preview preview-tower"></span><span>Ruined Relics</span></button>
    </div></div>
  </details>
</section></section><section class="section-block preference-panel"><div class="section-heading"><span>SOUND</span><small>APP AUDIO</small></div><div class="setting-row"><div><h3>Sound effects & voice</h3><p>Opening chime, spoken title, interface clicks, and subtle interface sounds.</p></div><button class="preference-toggle" type="button" data-sound-toggle aria-pressed="true">Sound On</button></div></section><section class="section-block floating-mode-settings"><div class="section-heading"><span>FLOATING MODE</span><small>ANDROID OVERLAY</small></div><p class="muted">Keep the same interactive Merzkava session in a movable mini window above other apps. Android will ask for permission the first time.</p><button class="action-button" type="button" data-floating-start>Start Floating Mode <span>↗</span></button></section><div class="setting-row"><div><h3>Save location</h3><p>Local device database</p></div><span class="setting-value">SQLITE</span></div><div class="setting-row"><div><h3>AI Game Master</h3><p>Sign in with Supabase to use the authenticated AI Gateway.</p></div><span class="setting-value">GATEWAY</span></div><div class="setting-row"><div><h3>Canon source</h3><p>Antarezka / merzkava-universe</p></div><span class="setting-value">ACTIVE</span></div>`
};
export function renderScreen(screen: ScreenId, characters: Character[] = [], registryStatus = "Registered characters are loaded from the pinned players.md snapshot.", ledgerEntries: LedgerEntry[] = [], inventorySnapshot?: InventorySnapshot): string {
  if (screen === "offline-game") return renderExpeditionInterface();
  if (screen === "character") return characterView(characters, registryStatus);
  if (screen === "inventory") return inventoryView(ledgerEntries, inventorySnapshot);
  if (screen === "map") return renderLoreLibrary();
  if (screen === "gameplay") {
    const options = characters.map(character => `<option value="${escapeHtml(character.id)}">${escapeHtml(character.name)}</option>`).join("");
    return views.gameplay.replace("{{CHARACTER_OPTIONS}}", options);
  }
  return views[screen];
}
