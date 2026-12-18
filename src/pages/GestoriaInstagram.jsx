import React, { useEffect, useMemo, useState } from 'react'
import './gestoria-instagram.css'

// Communication > Instagram.
// Tests : 10 réels d'essai par jour, sujets différents, statistiques à 24 h et 72 h.
// Rien n'est jamais publié d'ici : Amely publie elle-même dans Instagram, l'outil sert à préparer et à comparer.

const COMPTES = ['Amely à Majorque', 'Range Ton Biz']
const DA_COMPTE = { 'Amely à Majorque': ['vert_eau', 'enquete_sepia', 'carnet_nb'], 'Range Ton Biz': ['range_ton_biz'] }
const COMPTE_KEY = 'qg-instagram-compte'
const readCompte = () => { try { return COMPTES.includes(localStorage.getItem(COMPTE_KEY)) ? localStorage.getItem(COMPTE_KEY) : COMPTES[0] } catch { return COMPTES[0] } }
const STATUTS = ['idée', 'à monter', 'monté', 'publié en essai', 'partagé à tous', 'abandonné']
const STATS = [['vues', 'Vues'], ['partages', 'Partages'], ['enregistrements', 'Enreg.'], ['likes', 'Likes'], ['commentaires', 'Comm.']]
const PAR_JOUR = 5
const OBJ = { abonnés: 'Abonnés', enregistrements: 'Enregistrements', partages: 'Partages', commentaires: 'Commentaires', vitrine: 'Vitrine pro' }

const iso = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10) }
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d) }
const jourFr = s => new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const newId = () => Math.random().toString(36).slice(2, 10)
const emptyStats = () => Object.fromEntries(STATS.map(([k]) => [k, null]))
const emptySlot = compte => ({ id: newId(), sujet: '', hook: '', reel: '', compte, statut: 'idée', s24: emptyStats(), s72: emptyStats(), note: '' })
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

// Statistiques lues sur Instagram (comptes reliés). Lecture seule.
function useIgStats() {
  const [st, setSt] = useState({ load: 'loading' })
  const charger = (actualiser = false, compte = null) => {
    setSt(x => ({ ...x, load: x.data ? 'refresh' : 'loading' }))
    const q = new URLSearchParams({ action: 'stats', ...(actualiser && { actualiser: '1' }), ...(compte && { compte }) })
    return fetch('/api/gestoria-instagram?' + q, { cache: 'no-store' }).then(async r => {
      if (r.status === 401) window.dispatchEvent(new Event('gestoria-auth-expired'))
      if (!r.ok) throw new Error()
      setSt({ load: 'ready', data: await r.json() })
    }).catch(() => setSt(x => ({ ...x, load: 'error' })))
  }
  useEffect(() => { charger() }, [])
  const envoyer = async (action, body) => {
    const r = await fetch('/api/gestoria-instagram?action=' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (r.status === 401) window.dispatchEvent(new Event('gestoria-auth-expired'))
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || 'Action impossible. Réessaie.')
    return j
  }
  return { st, charger, envoyer }
}

const quand = d => d ? new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
const fmt = n => n === null || n === undefined ? '—' : Number(n).toLocaleString('fr-FR')
const scoreIg = m => m.vues ? Math.round(((m.partages || 0) + (m.enregistrements || 0)) / m.vues * 1000) : null
const titreIg = m => (m.legende || '').split('\n')[0].slice(0, 90) || 'Publication sans légende'
// Chiffres Instagram -> cases de la grille (vues, partages, enregistrements, likes, commentaires).
const versCase = m => ({ vues: m.vues, partages: m.partages, enregistrements: m.enregistrements, likes: m.likes, commentaires: m.commentaires })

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


function IdeaPicker({ idees, onPick }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const list = idees.filter(i => !q || norm(i.sujet).includes(norm(q))).sort((a, b) => a.deja - b.deja)
  if (!open) return <div className="ig-actions"><button type="button" className="sec" onClick={() => setOpen(true)}>Piocher dans mes idées ({idees.filter(i => !i.deja).length} pas encore testées)</button></div>
  return <div className="ig-picker">
    <input value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher une idée…" aria-label="Chercher une idée" />
    <div className="ig-picker-list">
      {list.length === 0 && <p className="ig-meta" style={{ margin: 8 }}>Aucune idée. Ajoute-en dans Bibliothèque › Idées.</p>}
      {list.map(i => <button type="button" key={i.id} onClick={() => { onPick(i); setOpen(false) }}>
        <strong>{i.sujet}</strong>{i.hook && <span className="ig-meta">« {i.hook} »</span>}{i.deja && <span className="ig-chip">déjà testé</span>}
      </button>)}
    </div>
    <button type="button" className="ig-link" onClick={() => setOpen(false)}>Fermer</button>
  </div>
}

function IgPicker({ compte, onPick }) {
  const { st } = useIgStats()
  const [open, setOpen] = useState(false)
  const c = st.data?.connexion?.[compte]
  const medias = st.data?.stats?.[compte]?.medias || []
  if (st.load === 'loading' || !c?.relie || !medias.length) return null
  if (!open) return <div className="ig-actions"><button type="button" className="sec" onClick={() => setOpen(true)}>Remplir avec les chiffres d’Instagram</button></div>
  return <div className="ig-picker">
    <p className="ig-meta" style={{ margin: 0 }}>Choisis la publication qui correspond à cette case. Les chiffres vont dans « 24 h » si elle a moins de 2 jours, sinon dans « 72 h ».</p>
    <div className="ig-picker-list">
      {medias.map(m => <button type="button" key={m.id} onClick={() => { onPick(m); setOpen(false) }}>
        <strong>{titreIg(m)}</strong><span className="ig-meta">{quand(m.date)} · {m.type} · {fmt(m.vues)} vues</span>
      </button>)}
    </div>
    <button type="button" className="ig-link" onClick={() => setOpen(false)}>Fermer</button>
  </div>
}

function SlotEditor({ slot, index, lib, idees, autresSujets, onSave, onCancel, onDelete, saving }) {
  const [s, setS] = useState(slot)
  const set = patch => setS(x => ({ ...x, ...patch }))
  const reel = lib.reels.find(r => r.id === s.reel)
  const doublon = s.sujet && autresSujets.includes(norm(s.sujet))
  return <section className="mg-panel ig-wrap">
    <div className="ig-actions"><button type="button" className="sec" onClick={onCancel}>← Retour à la journée</button></div>
    <p className="mg-section-label" style={{ margin: 0 }}>Case {index + 1} · {s.compte}</p>
    <IdeaPicker idees={idees} onPick={i => set({ sujet: i.sujet, hook: i.hook || s.hook })} />
    <label className="ig-field"><span>Sujet</span><input value={s.sujet} onChange={e => set({ sujet: e.target.value })} placeholder="De quoi parle ce réel ?" /></label>
    {doublon && <p className="ig-chip warn" role="alert">Ce sujet est déjà dans une autre case de ce jour.</p>}
    <label className="ig-field"><span>Hook (texte des 2 premières secondes)</span><input value={s.hook} onChange={e => set({ hook: e.target.value })} /></label>
    <label className="ig-field"><span>Statut</span>
      <select value={s.statut} onChange={e => set({ statut: e.target.value })}>{STATUTS.map(x => <option key={x}>{x}</option>)}</select></label>
    <label className="ig-field"><span>Réel monté (facultatif)</span>
      <select value={s.reel} onChange={e => set({ reel: e.target.value })}>
        <option value="">Aucun pour l’instant</option>
        {lib.reels.filter(r => (r.compte || COMPTES[0]) === s.compte).map(r => <option key={r.id} value={r.id}>{r.titre}</option>)}
      </select>
    </label>
    {reel && <div className="ig-today">
      {reel.couverture && <img className="ig-cover" style={{ maxWidth: 120 }} src={reel.couverture} alt="" />}
      <div className="ig-actions" style={{ alignContent: 'start' }}>
        <a href={reel.drive} target="_blank" rel="noreferrer">Ouvrir la vidéo</a>
        <CopyButton text={reel.legende + '\n\n' + reel.hashtags} />
      </div>
    </div>}
    <IgPicker compte={s.compte} onPick={m => {
      const age = Date.now() - new Date(m.date).getTime()
      set(age < 48 * 3600e3 ? { s24: versCase(m) } : { s72: versCase(m) })
    }} />
    <StatInputs label="Statistiques à 24 h" value={s.s24} onChange={v => set({ s24: v })} />
    <StatInputs label="Statistiques à 72 h" value={s.s72} onChange={v => set({ s72: v })} />
    <label className="ig-field"><span>Note</span><textarea rows="3" value={s.note} onChange={e => set({ note: e.target.value })} /></label>
    <div className="ig-actions">
      <button type="button" disabled={saving} onClick={() => onSave(s)}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
      <button type="button" className="sec" onClick={onDelete}>Vider la case</button>
    </div>
  </section>
}

function Aujourdhui({ data, lib, compte, save, saving }) {
  const [jour, setJour] = useState(iso(new Date()))
  const [edit, setEdit] = useState(null)
  const tout = data.jours[jour] || []
  const vue = tout.map((s, i) => ({ s, i })).filter(x => x.s.compte === compte)
  const idees = useMemo(() => {
    const testes = new Set(Object.values(data.jours).flat().filter(s => s.sujet && s.compte === compte).map(s => norm(s.sujet)))
    const sugg = compte === COMPTES[0] ? lib.idees.map((i, n) => ({ ...i, id: 'lib' + n })) : []
    return [...data.idees.filter(i => i.compte === compte), ...sugg].map(i => ({ ...i, deja: testes.has(norm(i.sujet)) }))
  }, [data, lib, compte])
  const remplis = vue.filter(x => x.s.sujet).length
  const differents = new Set(vue.filter(x => x.s.sujet).map(x => norm(x.s.sujet))).size
  const writeDay = list => save(d => ({ ...d, jours: { ...d.jours, [jour]: list } }))

  if (edit !== null) {
    const autres = vue.filter(x => x.i !== edit).map(x => norm(x.s.sujet)).filter(Boolean)
    return <SlotEditor key={jour + edit} slot={tout[edit]} index={vue.findIndex(x => x.i === edit)} lib={lib} idees={idees} autresSujets={autres} saving={saving}
      onCancel={() => setEdit(null)}
      onDelete={async () => { if (await writeDay(tout.map((x, i) => i === edit ? { ...emptySlot(compte), id: x.id } : x))) setEdit(null) }}
      onSave={async s => { if (await writeDay(tout.map((x, i) => i === edit ? s : x))) setEdit(null) }} />
  }

  return <section className="mg-panel ig-wrap">
    <div className="ig-daynav">
      <button type="button" aria-label="Jour précédent" onClick={() => setJour(addDays(jour, -1))}>←</button>
      <div style={{ textAlign: 'center' }}><strong style={{ textTransform: 'capitalize' }}>{jourFr(jour)}</strong>
        {jour !== iso(new Date()) && <div><button type="button" className="ig-link" onClick={() => setJour(iso(new Date()))}>Revenir à aujourd’hui</button></div>}</div>
      <button type="button" aria-label="Jour suivant" onClick={() => setJour(addDays(jour, 1))}>→</button>
    </div>
    {vue.length === 0
      ? <div className="ig-wrap" style={{ textAlign: 'center' }}>
          <p style={{ margin: 0 }}>Aucun réel d’essai prévu ce jour.</p>
          <div className="ig-actions" style={{ justifyContent: 'center' }}><button type="button" disabled={saving} onClick={() => writeDay([...tout, ...Array.from({ length: PAR_JOUR }, () => emptySlot(compte))])}>Préparer {PAR_JOUR} cases</button></div>
        </div>
      : <>
        <p className="ig-meta" style={{ margin: 0 }}>{remplis}/{vue.length} sujets choisis · {differents === remplis ? 'tous différents' : <strong className="ig-warn-text">{remplis - differents} en double</strong>}</p>
        <div className="ig-week">
          {vue.map(({ s, i }, n) => {
            const m = mesure(s)
            const r = lib.reels.find(x => x.id === s.reel)
            return <button type="button" key={s.id} className={'ig-day' + (s.statut === 'abandonné' ? ' done' : '')} onClick={() => { setEdit(i); window.scrollTo(0, 0) }}>
              {r?.couverture ? <img src={r.couverture} alt="" /> : <span className="ph">{n + 1}</span>}
              <span style={{ display: 'grid', gap: 3 }}>
                <strong>{s.sujet || <span className="ig-meta">Case vide — touche pour choisir un sujet</span>}</strong>
                {s.hook && <span className="ig-meta">« {s.hook} »</span>}
                <span><span className="ig-chip">{s.statut}</span>{m && <span className="ig-chip">{m.vues} vues · score {m.score}</span>}</span>
              </span>
            </button>
          })}
        </div>
        {vue.length < 15 && <div className="ig-actions"><button type="button" className="sec" disabled={saving} onClick={() => writeDay([...tout, emptySlot(compte)])}>Ajouter une case</button></div>}
      </>}
    <p className="ig-meta" style={{ margin: 0 }}>Publie en « Essai » dans Instagram et espace-les dans la journée. Note les chiffres à 24 h puis à 72 h (« Voir les statistiques de l’essai »).</p>
  </section>
}

function StatsInstagram({ compte }) {
  const { st, charger } = useIgStats()
  const [tri, setTri] = useState('recent')
  if (st.load === 'loading') return <section className="mg-panel"><p role="status" style={{ margin: 0 }}>Lecture des statistiques Instagram…</p></section>
  if (st.load === 'error' && !st.data) return <section className="mg-panel" role="alert"><p style={{ margin: 0 }}>Les statistiques Instagram n’ont pas pu être chargées.</p><div className="ig-actions"><button type="button" onClick={() => charger()}>Réessayer</button></div></section>
  const c = st.data.connexion[compte]
  const s = st.data.stats[compte]
  if (!c?.relie) return <section className="mg-panel ig-wrap">
    <p className="mg-section-label" style={{ margin: 0 }}>Statistiques Instagram</p>
    <p style={{ margin: 0 }}><span className="ig-chip warn">{compte} n’est pas encore relié</span></p>
    <p className="ig-meta" style={{ margin: 0 }}>Relie le compte dans Repères › Connexion Instagram : les vues, partages et enregistrements de chaque publication arriveront ici tout seuls.</p>
  </section>
  const medias = [...(s?.medias || [])].map(m => ({ ...m, score: scoreIg(m) }))
  if (tri === 'score') medias.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (b.vues || 0) - (a.vues || 0))
  const reels = (s?.medias || []).filter(m => m.vues)
  const moy = k => reels.length ? Math.round(reels.reduce((t, m) => t + (m[k] || 0), 0) / reels.length) : null
  return <section className="mg-panel ig-wrap">
    <div className="ig-head">
      <p className="mg-section-label" style={{ margin: 0 }}>Statistiques Instagram · @{c.username}</p>
      <button type="button" className="ig-link" disabled={st.load === 'refresh'} onClick={() => charger(true, compte)}>{st.load === 'refresh' ? 'Actualisation…' : 'Actualiser'}</button>
    </div>
    {s?.erreur && <p className="ig-chip warn" role="alert" style={{ whiteSpace: 'normal' }}>{s.erreur}</p>}
    {s?.profil && <div className="ig-kpis">
      <div><strong>{fmt(s.profil.abonnes)}</strong><span>abonnés</span></div>
      <div><strong>{fmt(s.profil.publications)}</strong><span>publications</span></div>
      <div><strong>{fmt(moy('vues'))}</strong><span>vues en moyenne</span></div>
      <div><strong>{fmt(moy('partages'))}</strong><span>partages en moyenne</span></div>
    </div>}
    {s?.maj && <p className="ig-meta" style={{ margin: 0 }}>Mis à jour le {quand(s.maj)} · les {medias.length} dernières publications · lecture seule</p>}
    {medias.length > 0 && <div className="ig-seg" role="group" aria-label="Trier">
      {[['recent', 'Les plus récentes'], ['score', 'Les plus partagées']].map(([id, l]) => <button key={id} type="button" aria-pressed={tri === id} onClick={() => setTri(id)}>{l}</button>)}
    </div>}
    <div className="ig-week">
      {medias.map(m => <a key={m.id} className="ig-day ig-post" href={m.lien} target="_blank" rel="noreferrer">
        {m.image ? <img src={m.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="ph" />}
        <span style={{ display: 'grid', gap: 4 }}>
          <strong>{titreIg(m)}</strong>
          <span className="ig-meta">{quand(m.date)} · {m.type}</span>
          <span className="ig-nums">
            <span><b>{fmt(m.vues)}</b> vues</span><span><b>{fmt(m.portee)}</b> comptes touchés</span>
            <span><b>{fmt(m.partages)}</b> partages</span><span><b>{fmt(m.enregistrements)}</b> enreg.</span>
            <span><b>{fmt(m.likes)}</b> likes</span><span><b>{fmt(m.commentaires)}</b> comm.</span>
          </span>
          {m.score !== null && <span><span className="ig-chip">score {m.score}</span></span>}
        </span>
      </a>)}
    </div>
    <p className="ig-meta" style={{ margin: 0 }}>Score = (partages + enregistrements) pour 1 000 vues. Les réels publiés en « Essai » peuvent ne pas apparaître ici tant qu’ils ne sont pas partagés à tous : pour eux, utilise « Remplir avec les chiffres d’Instagram » dans la case, ou note-les à la main.</p>
  </section>
}

function Resultats({ data, compte }) {
  return <div className="ig-wrap">
    <StatsInstagram compte={compte} />
    <ResultatsTests data={data} compte={compte} />
  </div>
}

function ResultatsTests({ data, compte }) {
  const all = Object.entries(data.jours).flatMap(([d, list]) => list.filter(s => s.compte === compte).map(s => ({ ...s, jour: d, m: mesure(s) }))).filter(s => s.m)
  all.sort((a, b) => b.m.score - a.m.score || b.m.vues - a.m.vues)
  if (!all.length) return <section className="mg-panel"><p className="mg-section-label" style={{ marginTop: 0 }}>Classement des réels d’essai</p><p style={{ margin: 0 }}>Pas encore de chiffres dans tes cases du jour. Dès qu’une case a ses vues (à la main ou depuis Instagram), elle apparaît ici, classée.</p></section>
  return <section className="mg-panel ig-wrap">
    <p className="mg-section-label" style={{ margin: 0 }}>Classement des réels d’essai</p>
    <p className="ig-meta" style={{ margin: 0 }}>Score = (partages + enregistrements) pour 1 000 vues : les signes qu’un sujet intéresse vraiment des inconnus.</p>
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

function Idees({ data, lib, compte, save, saving }) {
  const [sujet, setSujet] = useState('')
  const [hook, setHook] = useState('')
  const testes = new Set(Object.values(data.jours).flat().filter(s => s.sujet && s.compte === compte).map(s => norm(s.sujet)))
  const miennes = data.idees.filter(i => i.compte === compte)
  const sugg = compte === COMPTES[0] ? lib.idees : []
  const Item = ({ i, perso }) => <li>
    <strong>{i.sujet}</strong>{i.hook && <span className="ig-meta"> — « {i.hook} »</span>}
    {testes.has(norm(i.sujet)) && <span className="ig-chip">déjà testé</span>}
    {perso && <button type="button" className="ig-link" disabled={saving} onClick={() => save(d => ({ ...d, idees: d.idees.filter(x => x.id !== i.id) }))}>Retirer</button>}
  </li>
  return <div className="ig-wrap">
    <div className="ig-row" style={{ alignItems: 'end' }}>
      <label className="ig-field"><span>Nouvelle idée</span><input value={sujet} onChange={e => setSujet(e.target.value)} placeholder="Sujet" /></label>
      <label className="ig-field"><span>Hook (facultatif)</span><input value={hook} onChange={e => setHook(e.target.value)} /></label>
    </div>
    <div className="ig-actions"><button type="button" disabled={!sujet.trim() || saving} onClick={async () => {
      if (await save(d => ({ ...d, idees: [{ id: newId(), sujet: sujet.trim(), hook: hook.trim(), compte }, ...d.idees] }))) { setSujet(''); setHook('') }
    }}>Ajouter l’idée</button></div>
    {miennes.length > 0 && <><p className="mg-section-label" style={{ margin: 0 }}>Mes idées</p><ul className="ig-ideas">{miennes.map(i => <Item key={i.id} i={i} perso />)}</ul></>}
    {sugg.length > 0 && <><p className="mg-section-label" style={{ margin: 0 }}>Suggestions ({sugg.length})</p>
      <p className="ig-meta" style={{ margin: 0 }}>Des pistes, pas un planning. Faits à vérifier avant chaque montage.</p>
      <ul className="ig-ideas">{sugg.map((i, n) => <Item key={n} i={i} />)}</ul></>}
    {!miennes.length && !sugg.length && <p className="ig-meta" style={{ margin: 0 }}>Pas encore d’idée pour {compte}.</p>}
  </div>
}

function Reels({ lib, compte }) {
  const [sel, setSel] = useState(null)
  const reels = lib.reels.filter(r => (r.compte || COMPTES[0]) === compte)
  if (sel) return <div className="ig-wrap">
    <div className="ig-actions"><button type="button" className="sec" onClick={() => setSel(null)}>← Tous les réels</button></div>
    <ReelDetail reel={sel} />
  </div>
  return <div className="ig-wrap">
    {!reels.length && <p className="ig-meta" style={{ margin: 0 }}>Aucun réel monté pour {compte}.</p>}
    <div className="ig-grid">
      {reels.map(r => <button type="button" key={r.id} className="ig-card" onClick={() => { setSel(r); window.scrollTo(0, 0) }}>
        {r.couverture ? <img src={r.couverture} alt="" /> : null}
        <span className="b"><strong>{r.titre}</strong><span className="ig-meta">{OBJ[r.objectif] || r.objectif}</span></span>
      </button>)}
    </div>
    <div className="ig-actions"><a className="sec" href={lib.liens.reels} target="_blank" rel="noreferrer">Dossier « Réels montés » dans Drive</a></div>
    <p className="ig-meta" style={{ margin: 0 }}>Nouveaux montages : dépose tes vidéos dans « Rushes à trier » puis demande à Claude de monter les sujets du jour.</p>
  </div>
}

function Bibliotheque(props) {
  const [vue, setVue] = useState('idees')
  return <section className="mg-panel ig-wrap">
    <div className="ig-seg" role="group" aria-label="Bibliothèque">
      {[['idees', 'Idées'], ['reels', 'Réels montés'], ['rushes', 'Rushes']].map(([id, l]) => <button key={id} type="button" aria-pressed={vue === id} onClick={() => setVue(id)}>{l}</button>)}
    </div>
    {vue === 'idees' && <Idees {...props} />}
    {vue === 'reels' && <Reels {...props} />}
    {vue === 'rushes' && <Rushes lib={props.lib} />}
  </section>
}

function Rushes({ lib }) {
  const [lieu, setLieu] = useState('')
  const [filtre, setFiltre] = useState('')
  const lieux = useMemo(() => [...new Set(lib.rushes.map(r => r.lieu))], [lib])
  const list = lib.rushes.filter(r => (!lieu || r.lieu === lieu) && (
    !filtre || (filtre === 'hook' && r.hook) || (filtre === 'neuf' && !r.usages.length) || (filtre === 'alerte' && r.alertes.length)))
  return <div className="ig-wrap">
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
  </div>
}

function ReelDetail({ reel }) {
  const text = reel.legende + '\n\n' + reel.hashtags
  return <div className="ig-today">
    {reel.couverture ? <img className="ig-cover" src={reel.couverture} alt={'Couverture : ' + reel.titre} /> : <div className="ig-cover" />}
    <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
      <h3 style={{ margin: 0 }}>{reel.titre}</h3>
      <div><span className="ig-chip">{OBJ[reel.objectif] || reel.objectif}</span><span className={'ig-chip' + (reel.statut === 'prêt' ? '' : ' warn')}>{reel.statut}</span></div>
      {reel.legende ? <div className="ig-caption">{text}</div> : <p className="ig-meta" style={{ margin: 0 }}>Légende pas encore enregistrée dans le QG. Demande-la à Claude avec le nom du réel : « {reel.id} ».</p>}
      <div className="ig-actions"><a href={reel.drive} target="_blank" rel="noreferrer">Ouvrir la vidéo</a>{reel.legende && <CopyButton text={text} />}</div>
    </div>
  </div>
}

const DA_NOMS = { vert_eau: 'Vert d’eau — Amely à Majorque', enquete_sepia: 'Enquête sépia — L’enquête Sóller', carnet_nb: 'Carnet noir et blanc — Carnet du lundi', range_ton_biz: 'Range Ton Biz' }
const DA_FOND = { vert_eau: '#1d2b2a', enquete_sepia: '#3b2a1c', carnet_nb: '#222', range_ton_biz: '#f3e7dc' }


function Reperes({ lib, compte }) {
  const c = lib.strategie.comptes.find(x => x.nom === compte) || lib.strategie.comptes[0]
  return <div className="ig-wrap">
    <section className="mg-panel" style={{ display: 'grid', gap: 10 }}>
      <p className="mg-section-label" style={{ margin: 0 }}>Stratégie · {c.handle}</p>
      <p style={{ margin: 0 }}>{c.role}</p>
      <div><strong>Objectifs</strong><ul className="ig-list">{c.objectifs.map(o => <li key={o}>{o}</li>)}</ul></div>
      <div><strong>Ton</strong><p style={{ margin: '4px 0 0' }}>{c.ton}</p></div>
      <div><strong>Piliers</strong><div style={{ marginTop: 4 }}>{c.piliers.map(p => <span key={p} className="ig-chip">{p}</span>)}</div></div>
      {c.series.length > 0 && <div><strong>Séries</strong><ul className="ig-list">{c.series.map(([n, d]) => <li key={n}><strong>{n}</strong> : {d}</li>)}</ul></div>}
      <div><strong>Règles</strong><ul className="ig-list">{lib.strategie.regles.map(r => <li key={r}>{r}</li>)}</ul></div>
    </section>
    <p className="mg-section-label" style={{ margin: 0 }}>Direction artistique</p>
    <div className="ig-da">
      {(DA_COMPTE[compte] || []).filter(k => lib.directions[k]).map(k => { const d = lib.directions[k]; return <section key={k} className="mg-panel" style={{ display: 'grid', gap: 10 }}>
        <h3 style={{ margin: 0 }}>{DA_NOMS[k] || k}</h3>
        <div style={{ background: DA_FOND[k] || '#222', borderRadius: 12, padding: '22px 16px', color: k === 'range_ton_biz' ? '#3a2a20' : '#fff', fontFamily: 'Georgia, serif', fontSize: 22, lineHeight: 1.25 }}>
          {compte === COMPTES[0] ? <>Ce que Majorque <em style={{ color: rgb(d.accent) }}>cache</em></> : <>Ton business doit <em style={{ color: rgb(d.accent) }}>fonctionner pour toi</em></>}
        </div>
        <div className="ig-swatches"><span className="ig-swatch" style={{ background: rgb(d.accent) }} title="Accent" /><span className="ig-swatch" style={{ background: DA_FOND[k] }} title="Fond" /><span className="ig-swatch" style={{ background: '#fff' }} title="Texte" /></div>
        <p style={{ margin: 0 }}>{d.doc}</p>
      </section> })}
    </div>
    <section className="mg-panel ig-wrap"><p className="mg-section-label" style={{ margin: 0 }}>Carrousels</p>
      <div className="ig-actions"><a href={lib.liens.atelier} target="_blank" rel="noreferrer">Ouvrir le générateur de carrousels</a></div></section>
    <Connexion compte={compte} />
  </div>
}

function Connexion({ compte }) {
  const { st, charger, envoyer } = useIgStats()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [guide, setGuide] = useState(false)
  const c = st.data?.connexion?.[compte]
  const relier = async () => {
    setBusy(true); setMsg(null)
    try { await envoyer('connecter', { compte, token }); setToken(''); setMsg({ text: 'Compte relié. Les statistiques arrivent dans Résultats.' }); await charger(true, compte) }
    catch (e) { setMsg({ error: true, text: e.message }) }
    finally { setBusy(false) }
  }
  const couper = async () => {
    if (!window.confirm('Couper le lien entre le QG et ' + compte + ' ? Les statistiques ne seront plus mises à jour.')) return
    setBusy(true); setMsg(null)
    try { await envoyer('deconnecter', { compte }); setMsg({ text: 'Lien coupé.' }); await charger() }
    catch (e) { setMsg({ error: true, text: e.message }) }
    finally { setBusy(false) }
  }
  return <section className="mg-panel ig-wrap" id="connexion-instagram">
    <p className="mg-section-label" style={{ margin: 0 }}>Connexion Instagram · {compte}</p>
    {st.load === 'loading' ? <p role="status" style={{ margin: 0 }}>Vérification…</p>
      : c?.relie ? <>
        <p style={{ margin: 0 }}><span className="ig-chip">Relié à @{c.username}</span></p>
        <p className="ig-meta" style={{ margin: 0 }}>Relié le {quand(c.connecteLe)}. La clé est prolongée automatiquement chaque semaine (valable au moins jusqu’au {new Date(c.valableJusquau + 'T12:00:00').toLocaleDateString('fr-FR')}).</p>
        <div className="ig-actions"><button type="button" className="sec" disabled={busy} onClick={couper}>Couper le lien</button></div>
      </> : <>
        <p style={{ margin: 0 }}><span className="ig-chip warn">Pas encore relié</span></p>
        <p style={{ margin: 0 }}>Une fois relié, Résultats affiche tout seul les vues, comptes touchés, partages, enregistrements, likes et commentaires de chaque publication, et ton nombre d’abonnés.</p>
        <label className="ig-field"><span>Clé d’accès Instagram (à coller)</span>
          <textarea rows="3" value={token} onChange={e => setToken(e.target.value)} placeholder="IGAA…" autoComplete="off" spellCheck="false" /></label>
        <div className="ig-actions"><button type="button" disabled={busy || token.trim().length < 40} onClick={relier}>{busy ? 'Vérification…' : 'Relier ' + compte}</button></div>
      </>}
    {msg && <p className={'ig-chip' + (msg.error ? ' warn' : '')} role={msg.error ? 'alert' : 'status'} style={{ whiteSpace: 'normal' }}>{msg.text}</p>}
    <ul className="ig-list">
      <li>Lecture seule : rien n’est publié, commenté ni modifié.</li>
      <li>La clé reste dans le coffre du QG : elle n’est jamais réaffichée.</li>
      <li>Tu peux couper le lien ici, ou dans Instagram › Paramètres › Sites web et apps.</li>
    </ul>
    <button type="button" className="ig-link" onClick={() => setGuide(g => !g)}>{guide ? 'Masquer les étapes' : 'Comment obtenir la clé (une seule fois, sur ordinateur)'}</button>
    {guide && <ol className="ig-list ig-steps">
      <li>Dans Instagram : le compte doit être <strong>professionnel</strong> (Créateur ou Entreprise) et <strong>public</strong>. Paramètres › Type de compte et outils.</li>
      <li>Va sur <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com/apps</a>, connecte-toi avec Facebook, puis « Créer une app ».</li>
      <li>Cas d’utilisation : « Gérer les messages et le contenu sur Instagram ». Nom : « Le QG ». Inutile de la publier.</li>
      <li>Dans le cas d’utilisation, ouvre « Autorisations » et ajoute <strong>instagram_business_manage_insights</strong> (c’est elle qui donne accès aux statistiques).</li>
      <li>Ouvre « Configuration de l’API avec la connexion Instagram » › section « Générer des tokens d’accès » › « Ajouter un compte » : connecte-toi avec {compte} et accepte.</li>
      <li>Clique sur « Générer le token » à côté du compte, copie-le en entier, colle-le ci-dessus et clique sur « Relier ».</li>
      <li>Pour l’autre compte : choisis-le en haut de l’onglet, puis refais les étapes 5 et 6 dans la même app.</li>
    </ol>}
  </section>
}

// Stats réseaux : les relevés datés déposés par Muse (outil MCP reseaux_releve),
// un par compte et par date, stockés dans le CRM (crm.reseaux). Lecture seule ici :
// on suit l'évolution, relevé après relevé, sans mélanger les deux comptes.
const COMPTE_CLE = { 'Amely à Majorque': 'amely_a_majorque', 'Range Ton Biz': 'rangetonbizz' }

function StatsReseaux({ reseaux, compte, crmReady }) {
  const cle = COMPTE_CLE[compte]
  const liste = (Array.isArray(reseaux) ? reseaux : []).filter(r => r.compte === cle)
  const dernier = liste[0] || null
  const chiffres = r => [
    ['Abonnés', r.abonnes], ['Vues', r.vues], ['Spectateurs', r.spectateurs], ['Interactions', r.interactions],
    ['Visites du profil', r.visitesProfil], ['Clics sur le lien bio', r.clicsBio], ['Abonnés nets', r.netAbonnes],
  ]
  return <section className="mg-panel ig-wrap">
    <p className="mg-section-label" style={{ margin: 0 }}>Stats réseaux · {compte}</p>
    {!crmReady ? <p role="status" style={{ margin: 0 }}>Chargement des relevés…</p>
      : !dernier ? <p style={{ margin: 0 }}>Aucun relevé déposé pour ce compte pour l’instant. Muse en dépose un à chaque point Instagram, et il apparaît ici, daté.</p>
      : <>
        <p className="ig-meta" style={{ margin: 0 }}>Relevé du {new Date(dernier.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
          {dernier.periodeDebut && dernier.periodeFin && <> · période du {new Date(dernier.periodeDebut + 'T12:00:00').toLocaleDateString('fr-FR')} au {new Date(dernier.periodeFin + 'T12:00:00').toLocaleDateString('fr-FR')}</>}</p>
        <div className="ig-grid">
          {chiffres(dernier).map(([label, v]) => <div key={label} className="ig-card"><div className="b">
            <span className="ig-meta">{label}</span><strong className="ig-stat-num">{fmt(v)}</strong>
          </div></div>)}
          <div className="ig-card"><div className="b">
            <span className="ig-meta">Publiés sur la période</span>
            <strong className="ig-stat-num">{fmt(dernier.publies?.posts)} posts · {fmt(dernier.publies?.reels)} reels · {fmt(dernier.publies?.stories)} stories</strong>
          </div></div>
        </div>
        {dernier.meilleurs?.length > 0 && <>
          <h3 style={{ margin: 0 }}>Meilleurs contenus (valeurs à vie au jour du relevé)</h3>
          <ul className="ig-list">
            {dernier.meilleurs.map((m, i) => <li key={i}>
              {m.lien ? <a href={m.lien} target="_blank" rel="noreferrer">{m.titre}</a> : m.titre}
              {' — '}{fmt(m.vues)} vues · {fmt(m.likes)} likes · {fmt(m.commentaires)} commentaires{m.reposts !== null && m.reposts !== undefined ? ' · ' + fmt(m.reposts) + ' reposts' : ''}
            </li>)}
          </ul>
        </>}
        {dernier.note && <p className="ig-caption">{dernier.note}</p>}
        {liste.length > 1 && <>
          <h3 style={{ margin: 0 }}>Historique des relevés</h3>
          <div className="ig-histo">
            <table>
              <thead><tr><th>Date</th><th>Abonnés</th><th>Vues</th><th>Spectateurs</th><th>Interactions</th><th>Visites profil</th><th>Clics bio</th></tr></thead>
              <tbody>{liste.map(r => <tr key={r.id}>
                <td>{new Date(r.date + 'T12:00:00').toLocaleDateString('fr-FR')}</td>
                <td>{fmt(r.abonnes)}</td><td>{fmt(r.vues)}</td><td>{fmt(r.spectateurs)}</td>
                <td>{fmt(r.interactions)}</td><td>{fmt(r.visitesProfil)}</td><td>{fmt(r.clicsBio)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </>}
      </>}
  </section>
}

export default function GestoriaInstagram({ section = 'instagram', reseaux, crmReady = true }) {
  const { st, load, save, saving, msg } = useInstagram()
  const [compte, setCompteState] = useState(readCompte)
  const setCompte = c => { setCompteState(c); try { localStorage.setItem(COMPTE_KEY, c) } catch { /* stockage indisponible */ } }
  if (st.load === 'loading') return <p role="status">Chargement…</p>
  if (st.load === 'error') return <div role="alert"><p>La communication n’a pas pu être chargée.</p><button type="button" onClick={load}>Réessayer</button></div>
  const props = { data: st.data, lib: st.lib, compte, save, saving }
  return <div className="ig-wrap">
    <div className="ig-seg ig-comptes" role="group" aria-label="Compte Instagram">
      {COMPTES.map(c => <button key={c} type="button" aria-pressed={compte === c} onClick={() => setCompte(c)}>{c}</button>)}
    </div>
    {msg && <div className="mg-save-feedback" role={msg.error ? 'alert' : 'status'}><p>{msg.text}</p></div>}
    {section === 'instagram' && <Aujourdhui key={compte} {...props} />}
    {section === 'ig-resultats' && <Resultats {...props} />}
    {section === 'ig-bibliotheque' && <Bibliotheque key={compte} {...props} />}
    {section === 'ig-reperes' && <Reperes {...props} />}
    {section === 'ig-stats' && <StatsReseaux reseaux={reseaux} compte={compte} crmReady={crmReady} />}
  </div>
}
