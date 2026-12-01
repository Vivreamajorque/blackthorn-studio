import React, { useEffect, useMemo, useState } from 'react'
import './gestoria-instagram.css'

// Communication > Instagram.
// Tests : 10 réels d'essai par jour, sujets différents, statistiques à 24 h et 72 h.
// Rien n'est jamais publié d'ici : Amely publie elle-même dans Instagram, l'outil sert à préparer et à comparer.

const SECTIONS = [['tests', 'Réels d’essai'], ['resultats', 'Résultats'], ['idees', 'Idées'], ['reels', 'Réels montés'], ['rushes', 'Rushes'], ['strategie', 'Stratégie'], ['da', 'Direction artistique'], ['connexion', 'Connexion Instagram']]
const STATUTS = ['idée', 'à monter', 'monté', 'publié en essai', 'partagé à tous', 'abandonné']
const STATS = [['vues', 'Vues'], ['partages', 'Partages'], ['enregistrements', 'Enreg.'], ['likes', 'Likes'], ['commentaires', 'Comm.']]
const PAR_JOUR = 10
const OBJ = { abonnés: 'Abonnés', enregistrements: 'Enregistrements', partages: 'Partages', commentaires: 'Commentaires', vitrine: 'Vitrine pro' }

const iso = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10) }
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d) }
const jourFr = s => new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const newId = () => Math.random().toString(36).slice(2, 10)
const emptyStats = () => Object.fromEntries(STATS.map(([k]) => [k, null]))
const emptySlot = () => ({ id: newId(), sujet: '', hook: '', reel: '', compte: 'Amely à Majorque', statut: 'idée', s24: emptyStats(), s72: emptyStats(), note: '' })
const norm = s => (s || '').trim().toLowerCase()
const rgb = a => Array.isArray(a) ? `rgb(${a.join(',')})` : '#ccc'

// Meilleure mesure disponible : 72 h sinon 24 h.
function mesure(slot) {
  const s = slot.s72?.vues ? slot.s72 : slot.s24?.vues ? slot.s24 : null
  if (!s) return null
  const inter = (s.partages || 0) + (s.enregistrements || 0)
  return { ...s, quand: s === slot.s72 ? '72 h' : '24 h', score: Math.round(inter / s.vues * 1000) }
}

function useInstagram() {
  const [st, setSt] = useState({ load: 'loading' })
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)
  const load = () => {
    setSt({ load: 'loading' })
    fetch('/api/gestoria-instagram', { cache: 'no-store' }).then(async r => {
      if (r.status === 401) window.dispatchEvent(new Event('gestoria-auth-expired'))
      if (!r.ok) throw new Error()
      const j = await r.json()
      setSt({ load: 'ready', revision: j.revision, data: j.data, lib: j.bibliotheque })
    }).catch(() => setSt({ load: 'error' }))
  }
  useEffect(load, [])
  useEffect(() => { if (!msg || msg.error) return; const t = setTimeout(() => setMsg(null), 2500); return () => clearTimeout(t) }, [msg])
  const save = async update => {
    setSaving(true); setMsg(null)
    try {
      let base = { revision: st.revision, data: st.data }, r, j
      for (let i = 0; i < 2; i++) {
        r = await fetch('/api/gestoria-instagram', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: base.revision, data: update(base.data) }) })
        if (r.status === 401) window.dispatchEvent(new Event('gestoria-auth-expired'))
        j = await r.json()
        if (r.status !== 409) break
        base = j
      }
      if (!r.ok) throw new Error(j.error || 'Enregistrement impossible.')
      setSt(s => ({ ...s, revision: j.revision, data: j.data }))
      setMsg({ text: 'Enregistré.' })
      return true
    } catch (e) {
      setMsg({ error: true, text: e.message || 'Enregistrement impossible. Réessaie.' })
      return false
    } finally { setSaving(false) }
  }
  return { st, load, save, saving, msg }
}

function CopyButton({ text, label = 'Copier la légende' }) {
  const [ok, setOk] = useState(false)
  return <button type="button" className="sec" onClick={() => {
    navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1600) }).catch(() => {})
  }}>{ok ? 'Copiée ✓' : label}</button>
}

function StatInputs({ label, value, onChange }) {
  return <fieldset className="ig-stats"><legend>{label}</legend>
    {STATS.map(([k, l]) => <label key={k}><span>{l}</span>
      <input type="number" inputMode="numeric" min="0" value={value?.[k] ?? ''} onChange={e => onChange({ ...value, [k]: e.target.value === '' ? null : Number(e.target.value) })} />
    </label>)}
  </fieldset>
}

function SlotEditor({ slot, index, lib, idees, autresSujets, onSave, onCancel, onDelete, saving }) {
  const [s, setS] = useState(slot)
  const set = patch => setS(x => ({ ...x, ...patch }))
  const reel = lib.reels.find(r => r.id === s.reel)
  const doublon = s.sujet && autresSujets.includes(norm(s.sujet))
  return <section className="mg-panel ig-wrap">
    <p className="mg-section-label">Case {index + 1}</p>
    <label className="ig-field"><span>Choisir une idée</span>
      <select value="" onChange={e => { const i = idees.find(x => x.id === e.target.value); if (i) set({ sujet: i.sujet, hook: i.hook || s.hook }) }}>
        <option value="">— Banque d’idées —</option>
        {idees.map(i => <option key={i.id} value={i.id}>{i.deja ? '✓ ' : ''}{i.sujet}</option>)}
      </select>
    </label>
    <label className="ig-field"><span>Sujet</span><input value={s.sujet} onChange={e => set({ sujet: e.target.value })} placeholder="De quoi parle ce réel ?" /></label>
    {doublon && <p className="ig-chip warn" role="alert">Ce sujet est déjà dans une autre case de ce jour.</p>}
    <label className="ig-field"><span>Hook (texte des 2 premières secondes)</span><input value={s.hook} onChange={e => set({ hook: e.target.value })} /></label>
    <div className="ig-row">
      <label className="ig-field"><span>Compte</span>
        <select value={s.compte} onChange={e => set({ compte: e.target.value })}>{lib.strategie.comptes.map(c => <option key={c.nom}>{c.nom}</option>)}</select></label>
      <label className="ig-field"><span>Statut</span>
        <select value={s.statut} onChange={e => set({ statut: e.target.value })}>{STATUTS.map(x => <option key={x}>{x}</option>)}</select></label>
    </div>
    <label className="ig-field"><span>Réel monté (facultatif)</span>
      <select value={s.reel} onChange={e => set({ reel: e.target.value })}>
        <option value="">Aucun pour l’instant</option>
        {lib.reels.map(r => <option key={r.id} value={r.id}>{r.titre}</option>)}
      </select>
    </label>
    {reel && <div className="ig-today">
      {reel.couverture && <img className="ig-cover" style={{ maxWidth: 120 }} src={reel.couverture} alt="" />}
      <div className="ig-actions" style={{ alignContent: 'start' }}>
        <a href={reel.drive} target="_blank" rel="noreferrer">Ouvrir la vidéo</a>
        <CopyButton text={reel.legende + '\n\n' + reel.hashtags} />
      </div>
    </div>}
    <StatInputs label="Statistiques à 24 h" value={s.s24} onChange={v => set({ s24: v })} />
    <StatInputs label="Statistiques à 72 h" value={s.s72} onChange={v => set({ s72: v })} />
    <label className="ig-field"><span>Note</span><textarea rows="3" value={s.note} onChange={e => set({ note: e.target.value })} /></label>
    <div className="ig-actions">
      <button type="button" disabled={saving} onClick={() => onSave(s)}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
      <button type="button" className="sec" onClick={onCancel}>Annuler</button>
      <button type="button" className="sec" onClick={onDelete}>Vider la case</button>
    </div>
  </section>
}

function Tests({ data, lib, save, saving }) {
  const [jour, setJour] = useState(iso(new Date()))
  const [edit, setEdit] = useState(null)
  const slots = data.jours[jour] || []
  const testes = useMemo(() => new Set(Object.values(data.jours).flat().filter(s => s.sujet).map(s => norm(s.sujet))), [data])
  const idees = useMemo(() => [...data.idees.map(i => ({ ...i, perso: true })), ...lib.idees.map((i, n) => ({ ...i, id: 'lib' + n }))]
    .map(i => ({ ...i, deja: testes.has(norm(i.sujet)) })), [data, lib, testes])
  const remplis = slots.filter(s => s.sujet).length
  const differents = new Set(slots.filter(s => s.sujet).map(s => norm(s.sujet))).size

  const writeDay = list => save(d => ({ ...d, jours: { ...d.jours, [jour]: list } }))

  if (edit !== null) {
    const autres = slots.filter((_, i) => i !== edit).map(s => norm(s.sujet)).filter(Boolean)
    return <SlotEditor key={jour + edit} slot={slots[edit]} index={edit} lib={lib} idees={idees} autresSujets={autres} saving={saving}
      onCancel={() => setEdit(null)}
      onDelete={async () => { if (await writeDay(slots.map((x, i) => i === edit ? { ...emptySlot(), id: x.id } : x))) setEdit(null) }}
      onSave={async s => { if (await writeDay(slots.map((x, i) => i === edit ? s : x))) setEdit(null) }} />
  }

  return <div className="ig-wrap">
    <section className="mg-panel ig-wrap">
      <div className="ig-daynav">
        <button type="button" className="sec" aria-label="Jour précédent" onClick={() => setJour(addDays(jour, -1))}>←</button>
        <div style={{ textAlign: 'center' }}><strong style={{ textTransform: 'capitalize' }}>{jourFr(jour)}</strong>
          {jour !== iso(new Date()) && <div><button type="button" className="ig-link" onClick={() => setJour(iso(new Date()))}>Revenir à aujourd’hui</button></div>}</div>
        <button type="button" className="sec" aria-label="Jour suivant" onClick={() => setJour(addDays(jour, 1))}>→</button>
      </div>
      {slots.length === 0
        ? <div className="ig-wrap" style={{ textAlign: 'center' }}>
            <p style={{ margin: 0 }}>Aucun réel d’essai prévu ce jour.</p>
            <div className="ig-actions" style={{ justifyContent: 'center' }}><button type="button" disabled={saving} onClick={() => writeDay(Array.from({ length: PAR_JOUR }, emptySlot))}>Préparer {PAR_JOUR} cases</button></div>
          </div>
        : <>
          <p className="ig-meta" style={{ margin: 0 }}>{remplis}/{slots.length} sujets choisis · {differents === remplis ? 'tous différents' : <strong className="ig-warn-text">{remplis - differents} en double</strong>}</p>
          <div className="ig-week">
            {slots.map((s, i) => {
              const m = mesure(s)
              const r = lib.reels.find(x => x.id === s.reel)
              return <button type="button" key={s.id} className={'ig-day' + (s.statut === 'abandonné' ? ' done' : '')} onClick={() => setEdit(i)}>
                {r?.couverture ? <img src={r.couverture} alt="" /> : <span className="ph">{i + 1}</span>}
                <span style={{ display: 'grid', gap: 3 }}>
                  <strong>{s.sujet || <span className="ig-meta">Case vide — touche pour choisir un sujet</span>}</strong>
                  {s.hook && <span className="ig-meta">« {s.hook} »</span>}
                  <span><span className="ig-chip">{s.statut}</span>{m && <span className="ig-chip">{m.vues} vues · score {m.score}</span>}</span>
                </span>
              </button>
            })}
          </div>
          {slots.length < 15 && <div className="ig-actions"><button type="button" className="sec" disabled={saving} onClick={() => writeDay([...slots, emptySlot()])}>Ajouter une case</button></div>}
        </>}
    </section>
    <p className="ig-meta" style={{ margin: 0 }}>Les réels d’essai sont montrés d’abord à des personnes qui ne te suivent pas. Note leurs chiffres à 24 h puis à 72 h, dans Instagram : « Voir les statistiques de l’essai ». Espace-les dans la journée.</p>
  </div>
}

function Resultats({ data }) {
  const all = Object.entries(data.jours).flatMap(([d, list]) => list.map(s => ({ ...s, jour: d, m: mesure(s) }))).filter(s => s.m)
  all.sort((a, b) => b.m.score - a.m.score || b.m.vues - a.m.vues)
  if (!all.length) return <section className="mg-panel"><p style={{ margin: 0 }}>Pas encore de chiffres. Dès que tu notes les vues d’un réel d’essai, il apparaît ici, classé.</p></section>
  return <section className="mg-panel ig-wrap">
    <p className="mg-section-label">Classement</p>
    <p className="ig-meta" style={{ margin: 0 }}>Score = (partages + enregistrements) pour 1 000 vues. Ce sont les signes qu’un sujet intéresse vraiment des inconnus.</p>
    <ol className="ig-rank">
      {all.map((s, i) => <li key={s.id} className={i < 3 ? 'top' : ''}>
        <strong>{s.sujet}</strong>
        <span className="ig-meta">{jourFr(s.jour)} · mesuré à {s.m.quand} · {s.statut}</span>
        <span>{s.m.vues} vues · {s.m.partages || 0} partages · {s.m.enregistrements || 0} enreg. · <strong>score {s.m.score}</strong></span>
        {i < 3 && s.statut === 'publié en essai' && <span className="ig-chip">À partager à tous ?</span>}
      </li>)}
    </ol>
  </section>
}

function Idees({ data, lib, save, saving }) {
  const [sujet, setSujet] = useState('')
  const [hook, setHook] = useState('')
  const testes = new Set(Object.values(data.jours).flat().filter(s => s.sujet).map(s => norm(s.sujet)))
  const Item = ({ i, perso }) => <li>
    <strong>{i.sujet}</strong>{i.hook && <span className="ig-meta"> — « {i.hook} »</span>}
    {testes.has(norm(i.sujet)) && <span className="ig-chip">déjà testé</span>}
    {perso && <button type="button" className="ig-link" disabled={saving} onClick={() => save(d => ({ ...d, idees: d.idees.filter(x => x.id !== i.id) }))}>Retirer</button>}
  </li>
  return <div className="ig-wrap">
    <section className="mg-panel ig-wrap">
      <p className="mg-section-label">Ajouter une idée</p>
      <label className="ig-field"><span>Sujet</span><input value={sujet} onChange={e => setSujet(e.target.value)} /></label>
      <label className="ig-field"><span>Hook (facultatif)</span><input value={hook} onChange={e => setHook(e.target.value)} /></label>
      <div className="ig-actions"><button type="button" disabled={!sujet.trim() || saving} onClick={async () => {
        if (await save(d => ({ ...d, idees: [{ id: newId(), sujet: sujet.trim(), hook: hook.trim() }, ...d.idees] }))) { setSujet(''); setHook('') }
      }}>Ajouter</button></div>
    </section>
    {data.idees.length > 0 && <section className="mg-panel"><p className="mg-section-label">Mes idées</p><ul className="ig-ideas">{data.idees.map(i => <Item key={i.id} i={i} perso />)}</ul></section>}
    <section className="mg-panel">
      <p className="mg-section-label">Suggestions ({lib.idees.length})</p>
      <p className="ig-meta" style={{ marginTop: 0 }}>Des pistes, pas un planning. Les faits sont à vérifier avant chaque montage.</p>
      <ul className="ig-ideas">{lib.idees.map((i, n) => <Item key={n} i={i} />)}</ul>
    </section>
  </div>
}

function ReelDetail({ reel }) {
  const text = reel.legende + '\n\n' + reel.hashtags
  return <div className="ig-today">
    {reel.couverture ? <img className="ig-cover" src={reel.couverture} alt={'Couverture : ' + reel.titre} /> : <div className="ig-cover" />}
    <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
      <h3 style={{ margin: 0 }}>{reel.titre}</h3>
      <div><span className="ig-chip">{OBJ[reel.objectif] || reel.objectif}</span><span className={'ig-chip' + (reel.statut === 'prêt' ? '' : ' warn')}>{reel.statut}</span></div>
      <div className="ig-caption">{text}</div>
      <div className="ig-actions"><a href={reel.drive} target="_blank" rel="noreferrer">Ouvrir la vidéo</a><CopyButton text={text} /></div>
    </div>
  </div>
}

function Reels({ lib }) {
  const [sel, setSel] = useState(null)
  if (sel) return <section className="mg-panel ig-wrap">
    <div className="ig-actions"><button type="button" className="sec" onClick={() => setSel(null)}>← Tous les réels</button></div>
    <ReelDetail reel={sel} />
  </section>
  return <section className="mg-panel ig-wrap">
    <p className="mg-section-label">{lib.reels.length} réels montés</p>
    <div className="ig-grid">
      {lib.reels.map(r => <button type="button" key={r.id} className="ig-card" onClick={() => { setSel(r); window.scrollTo(0, 0) }}>
        {r.couverture ? <img src={r.couverture} alt="" /> : null}
        <span className="b"><strong>{r.titre}</strong><span className="ig-meta">{OBJ[r.objectif] || r.objectif}</span></span>
      </button>)}
    </div>
    <div className="ig-actions"><a className="sec" href={lib.liens.reels} target="_blank" rel="noreferrer">Dossier « Réels montés » dans Drive</a></div>
    <p className="ig-meta" style={{ margin: 0 }}>Pour de nouveaux montages : dépose tes vidéos dans « Rushes à trier » et demande à Claude de monter les sujets du jour.</p>
  </section>
}

function Rushes({ lib }) {
  const [lieu, setLieu] = useState('')
  const [filtre, setFiltre] = useState('')
  const lieux = useMemo(() => [...new Set(lib.rushes.map(r => r.lieu))], [lib])
  const list = lib.rushes.filter(r => (!lieu || r.lieu === lieu) && (
    !filtre || (filtre === 'hook' && r.hook) || (filtre === 'neuf' && !r.usages.length) || (filtre === 'alerte' && r.alertes.length)))
  return <section className="mg-panel ig-wrap">
    <div className="ig-filters">
      <select value={lieu} onChange={e => setLieu(e.target.value)} aria-label="Lieu"><option value="">Tous les lieux</option>{lieux.map(l => <option key={l}>{l}</option>)}</select>
      <select value={filtre} onChange={e => setFiltre(e.target.value)} aria-label="Filtre"><option value="">Tous</option><option value="hook">Bons hooks</option><option value="neuf">Jamais utilisés</option><option value="alerte">Avec alerte</option></select>
    </div>
    <p className="ig-meta" style={{ margin: 0 }}>{list.length} rushes</p>
    <div className="ig-grid">
      {list.map(r => <div key={r.id} className="ig-card ig-rush">
        <img src={r.img} alt="" loading="lazy" />
        <div className="b">
          <strong>{r.sujet || r.id}</strong>
          <span className="ig-meta">{r.lieu} · {r.type === 'photo' ? 'photo' : Math.round(r.duree) + ' s'} · {'★'.repeat(r.note || 0)}</span>
          {r.usages.length ? <span className="ig-meta">Utilisé {r.usages.length}×</span> : <span className="ig-chip">jamais utilisé</span>}
          {r.alertes.map(a => <span key={a} className="ig-chip warn">{a}</span>)}
        </div>
      </div>)}
    </div>
    <div className="ig-actions"><a className="sec" href={lib.liens.rushes} target="_blank" rel="noreferrer">Rushes par lieu dans Drive</a></div>
  </section>
}

function Strategie({ lib }) {
  const s = lib.strategie
  return <div className="ig-wrap">
    {s.comptes.map(c => <section key={c.nom} className="mg-panel" style={{ display: 'grid', gap: 10 }}>
      <p className="mg-section-label">{c.handle}</p>
      <h3 style={{ margin: 0 }}>{c.nom}</h3>
      <p style={{ margin: 0 }}>{c.role}</p>
      <div><strong>Objectifs</strong><ul className="ig-list">{c.objectifs.map(o => <li key={o}>{o}</li>)}</ul></div>
      <div><strong>Ton</strong><p style={{ margin: '4px 0 0' }}>{c.ton}</p></div>
      <div><strong>Piliers</strong><div style={{ marginTop: 4 }}>{c.piliers.map(p => <span key={p} className="ig-chip">{p}</span>)}</div></div>
      {c.series.length > 0 && <div><strong>Séries</strong><ul className="ig-list">{c.series.map(([n, d]) => <li key={n}><strong>{n}</strong> : {d}</li>)}</ul></div>}
    </section>)}
    <section className="mg-panel"><p className="mg-section-label">Règles de publication</p><ul className="ig-list">{s.regles.map(r => <li key={r}>{r}</li>)}</ul></section>
    <section className="mg-panel ig-wrap"><p className="mg-section-label">Carrousels</p>
      <div className="ig-actions"><a href={lib.liens.atelier} target="_blank" rel="noreferrer">Ouvrir le générateur de carrousels</a></div></section>
  </div>
}

const DA_NOMS = { vert_eau: 'Vert d’eau — Amely à Majorque', enquete_sepia: 'Enquête sépia — L’enquête Sóller', carnet_nb: 'Carnet noir et blanc — Carnet du lundi', range_ton_biz: 'Range Ton Biz' }
const DA_FOND = { vert_eau: '#1d2b2a', enquete_sepia: '#3b2a1c', carnet_nb: '#222', range_ton_biz: '#f3e7dc' }

function Direction({ lib }) {
  return <div className="ig-da">
    {Object.entries(lib.directions).map(([k, d]) => <section key={k} className="mg-panel" style={{ display: 'grid', gap: 10 }}>
      <h3 style={{ margin: 0 }}>{DA_NOMS[k] || k}</h3>
      <div style={{ background: DA_FOND[k] || '#222', borderRadius: 12, padding: '22px 16px', color: k === 'range_ton_biz' ? '#3a2a20' : '#fff', fontFamily: 'Georgia, serif', fontSize: 22, lineHeight: 1.25 }}>
        Ce que Majorque <em style={{ color: rgb(d.accent) }}>cache</em>
      </div>
      <div className="ig-swatches"><span className="ig-swatch" style={{ background: rgb(d.accent) }} title="Accent" /><span className="ig-swatch" style={{ background: DA_FOND[k] }} title="Fond" /><span className="ig-swatch" style={{ background: '#fff' }} title="Texte" /></div>
      <p style={{ margin: 0 }}>{d.doc}</p>
      <p className="ig-meta" style={{ margin: 0 }}>Polices : {d.police || 'Cormorant'} + {d.sous_police || 'Cinzel'}</p>
    </section>)}
  </div>
}

function Connexion() {
  return <section className="mg-panel ig-wrap">
    <p className="mg-section-label">Connexion Instagram</p>
    <p style={{ margin: 0 }}><span className="ig-chip warn">Pas encore reliée</span></p>
    <p style={{ margin: 0 }}>Une fois reliée, l’onglet récupérera chaque jour les statistiques de tes réels (vues, partages, enregistrements…) : plus besoin de les noter à la main.</p>
    <ul className="ig-list">
      <li>Lecture seule : rien n’est publié, commenté ni modifié.</li>
      <li>Tu peux couper le lien à tout moment dans les réglages d’Instagram.</li>
      <li>À faire ensemble depuis ton ordinateur (environ 15 minutes).</li>
    </ul>
  </section>
}

export default function GestoriaInstagram() {
  const { st, load, save, saving, msg } = useInstagram()
  const [section, setSection] = useState('tests')
  if (st.load === 'loading') return <p role="status">Chargement de l’onglet Instagram…</p>
  if (st.load === 'error') return <div role="alert"><p>L’onglet Instagram n’a pas pu être chargé.</p><button type="button" onClick={load}>Réessayer</button></div>
  const { data, lib } = st
  return <div className="ig-wrap">
    <nav className="ig-tabs" aria-label="Instagram">
      {SECTIONS.map(([id, label]) => <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)}>{label}</button>)}
    </nav>
    {msg && <div className="mg-save-feedback" role={msg.error ? 'alert' : 'status'}><p>{msg.text}</p></div>}
    {section === 'tests' && <Tests data={data} lib={lib} save={save} saving={saving} />}
    {section === 'resultats' && <Resultats data={data} />}
    {section === 'idees' && <Idees data={data} lib={lib} save={save} saving={saving} />}
    {section === 'reels' && <Reels lib={lib} />}
    {section === 'rushes' && <Rushes lib={lib} />}
    {section === 'strategie' && <Strategie lib={lib} />}
    {section === 'da' && <Direction lib={lib} />}
    {section === 'connexion' && <Connexion />}
  </div>
}
