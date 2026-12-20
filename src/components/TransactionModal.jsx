import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ArrowDownRight, Camera, Banknote, CreditCard, Repeat, Wallet, Smartphone, Landmark, Trash2, Paperclip, Mic, RotateCcw, Zap } from "lucide-react";
import { C, todayLocal, euroPlain } from "../theme";
import { supabase } from "../lib/supabase";
import { deleteWithUndo, segnalaDatiCambiati } from "../lib/deleteWithUndo";
import { accoda, erroreDiRete } from "../lib/codaOffline";
import { TIPI_DETRAZIONE, riconosciDetraibile, avvisoTracciabilita } from "../lib/detrazioni";
import { leggiFotoScontrino } from "../lib/scontrino";
import { invalidateTransactions } from "../lib/fetchAllTransactions";
import { METODI_PAGAMENTO, normalizzaMetodo } from "../lib/metodiPagamento";
import { checkBudgetAlerts, testoAvviso } from "../lib/checkBudgetAlerts";
import { currentMonthLocal, addDaysISO, dataBreve } from "../lib/date";
import { notificaAltriMembri } from "../lib/notificaAltriMembri";
import { abitudiniVoci, scorciatoie, interpretaDettatura, categoriaPerParole } from "../lib/inserimentoRapido";
import { vibra } from "../lib/vibra";

// Dettatura: disponibile su Chrome/Android e Safari/iOS recenti.
const Riconoscimento = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { Sheet } from "./ui";
import CategoriaPicker from "./CategoriaPicker";
import { Field, TextInput, Select, AmountInput, Segmented, Chips, Toggle, Button, Notice, Hint, IconBubble } from "./ds";

const ICONE_METODO = { Contanti: Banknote, Bancomat: CreditCard, Bonifico: Repeat, PayPal: Wallet, "Google Pay": Smartphone, "Conto Corrente": Landmark };
const METODI = METODI_PAGAMENTO.map((m) => ({ ...m, icon: ICONE_METODO[m.key] }));
const FALLBACK_COLOR = C.purple;

/**
 * Modale unica per creare E modificare transazioni.
 * Se `existing` è passato, parte precompilata in modalità modifica (con eliminazione).
 * Se `zIndex` è passato, si sovrappone ad altri Sheet già aperti (es. dettaglio mese).
 */
export default function TransactionModal({ workspace, member, existing, prefill, defaultDate, onClose, onSaved, onDeleted, zIndex, readOnly }) {
  const { user } = useAuth();
  const showToast = useToast();
  // "Ripeti": parte da una transazione esistente ma salva una transazione NUOVA con data di oggi.
  const [modoRipeti, setModoRipeti] = useState(false);
  const isEdit = !!existing && !modoRipeti;

  const [members, setMembers] = useState([]);
  const [categorie, setCategorie] = useState([]);
  const [piuUsate, setPiuUsate] = useState([]);
  const [capitoli, setCapitoli] = useState([]);
  const [loadingRefs, setLoadingRefs] = useState(true);

  const [tipo, setTipo] = useState(existing?.tipo || "uscita");
  const [importo, setImporto] = useState(existing ? String(existing.importo).replace(".", ",") : "");
  const [personaId, setPersonaId] = useState(existing?.member_id || member?.id || null);
  const [descrizione, setDescrizione] = useState(existing?.voce || prefill?.voce || "");
  const [storicoVoci, setStoricoVoci] = useState([]);
  const [ultima, setUltima] = useState(null);
  const [rapide, setRapide] = useState([]);
  const [ascolto, setAscolto] = useState(false);
  const [dettato, setDettato] = useState("");
  const ricRef = useRef(null);
  const [suggerimentiAperti, setSuggerimentiAperti] = useState(false);
  const [categoriaSel, setCategoriaSel] = useState(
    existing?.macro_categoria ? { macro: existing.macro_categoria, micro: existing.micro_categoria || null, color: FALLBACK_COLOR } : null
  );
  const [metodo, setMetodo] = useState(normalizzaMetodo(existing?.modalita));
  const [categoriaProposta, setCategoriaProposta] = useState(null); // voce simile da cui è stata presa la categoria
  const [capitoloId, setCapitoloId] = useState(existing?.capitolo_id || null);
  const [detraibile, setDetraibile] = useState(existing?.detraibile || null);
  const detraibileToccato = useRef(!!existing); // su una spesa esistente non proponiamo nulla da soli
  const detraibileProposto = useRef(false);
  const [usaCapitolo, setUsaCapitolo] = useState(!!existing?.capitolo_id);
  // Conti tra voi: se la casa divide le spese, una spesa può essere "solo mia" (non si divide).
  const [personale, setPersonale] = useState(!!existing?.personale);
  const [divisioneAttiva, setDivisioneAttiva] = useState(false);
  const [data, setData] = useState(existing?.date || defaultDate || todayLocal());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const [receiptPath, setReceiptPath] = useState(existing?.receipt_url || null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!workspace) return;
    let annullato = false;
    supabase.from("divisione_spese").select("workspace_id").eq("workspace_id", workspace.id).maybeSingle()
      .then(({ data }) => { if (!annullato) setDivisioneAttiva(!!data); });
    return () => { annullato = true; };
  }, [workspace]);

  useEffect(() => {
    if (!workspace) return;
    let cancelled = false;

    async function load() {
      setLoadingRefs(true);
      const [{ data: mem }, { data: cats }, { data: recentTx }, { data: caps }] = await Promise.all([
        supabase.from("workspace_members").select("id, display_name, colore").eq("workspace_id", workspace.id).eq("status", "active"),
        supabase.from("category_mappings").select("macro_categoria, micro_categoria, color").eq("workspace_id", workspace.id),
        supabase.from("transactions").select("voce, importo, tipo, macro_categoria, micro_categoria, modalita, member_id, date").eq("workspace_id", workspace.id).order("date", { ascending: false }).order("created_at", { ascending: false }).limit(400),
        supabase.from("capitoli_spesa").select("id, nome, colore, icona").eq("workspace_id", workspace.id).order("data_inizio", { ascending: false }),
      ]);
      if (cancelled) return;

      setMembers(mem || []);
      setCapitoli(caps || []);

      const grouped = {};
      (cats || []).forEach((c) => {
        if (!grouped[c.macro_categoria]) grouped[c.macro_categoria] = { macro: c.macro_categoria, color: c.color || FALLBACK_COLOR, micro: [] };
        if (c.micro_categoria && !grouped[c.macro_categoria].micro.includes(c.micro_categoria)) {
          grouped[c.macro_categoria].micro.push(c.micro_categoria);
        }
      });
      setCategorie(Object.values(grouped));

      // Se stiamo modificando, allinea il colore reale della categoria già selezionata
      if (existing?.macro_categoria && grouped[existing.macro_categoria]) {
        setCategoriaSel((prev) => prev && { ...prev, color: grouped[existing.macro_categoria].color });
      }

      const freq = {};
      (recentTx || []).forEach((t) => {
        if (!t.macro_categoria || t.tipo !== "uscita") return;
        const key = `${t.macro_categoria}|||${t.micro_categoria || ""}`;
        freq[key] = (freq[key] || 0) + 1;
      });
      // Abitudini per voce: categoria, metodo e importo tipico dell'ultima volta.
      const abitudini = abitudiniVoci(recentTx || []).map((a) => ({ ...a, modalita: normalizzaMetodo(a.modalita) }));
      setStoricoVoci(abitudini);
      setRapide(scorciatoie(abitudini, todayLocal(), 3));
      setUltima((recentTx || []).find((t) => t.tipo === "uscita" && t.voce) || null);
      const top = Object.entries(freq)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([key]) => {
          const [macro, micro] = key.split("|||");
          const color = grouped[macro]?.color || FALLBACK_COLOR;
          return { macro, micro: micro || null, color };
        });
      setPiuUsate(top);

      setLoadingRefs(false);
    }
    load();
    return () => { cancelled = true; };
  }, [workspace]); // eslint-disable-line

  // Anteprima firmata dello scontrino già allegato (bucket privato)
  useEffect(() => {
    if (!receiptPath) { setReceiptPreviewUrl(null); return; }
    let cancelled = false;
    supabase.storage.from("receipts").createSignedUrl(receiptPath, 3600).then(({ data }) => {
      if (!cancelled && data) setReceiptPreviewUrl(data.signedUrl);
    });
    return () => { cancelled = true; };
  }, [receiptPath]);

  const suggerimentiVoce = useMemo(() => {
    const query = descrizione.trim().toLowerCase();
    if (!query) return [];
    const perPrefisso = storicoVoci.filter((v) => v.voce.toLowerCase().startsWith(query) && v.voce.toLowerCase() !== query);
    const perContenuto = storicoVoci.filter((v) => !v.voce.toLowerCase().startsWith(query) && v.voce.toLowerCase().includes(query));
    return [...perPrefisso, ...perContenuto].slice(0, 5);
  }, [descrizione, storicoVoci]);

  // Applica categoria e metodo dell'ultima volta che è stata usata questa voce.
  // Non sovrascrive scelte già fatte a mano (a meno che force = true, cioè tocco su un suggerimento).
  const applicaStorico = (v, force = false) => {
    if (v.macro && (force || !categoriaSel)) {
      const gruppo = categorie.find((g) => g.macro === v.macro);
      setCategoriaSel({ macro: v.macro, micro: v.micro, color: gruppo?.color || FALLBACK_COLOR });
    }
    if (v.modalita && (force || !metodo)) setMetodo(v.modalita);
    // Importo: quello di sempre, solo se non è già stato scritto.
    if (v.importoTipico && !importo) setImporto(Number(v.importoTipico).toFixed(2).replace(".", ","));
    if (v.tipo && v.tipo !== tipo && force) setTipo(v.tipo);
  };

  // Un tocco su una scorciatoia: compila tutto, resta solo "Salva".
  const compilaDa = (v) => {
    vibra();
    setTipo(v.tipo || "uscita");
    setImporto(Number(v.importoTipico ?? v.importo).toFixed(2).replace(".", ","));
    setDescrizione(v.voce);
    if (v.memberId ?? v.member_id) setPersonaId(v.memberId ?? v.member_id);
    const gruppo = categorie.find((g) => g.macro === (v.macro ?? v.macro_categoria));
    if (v.macro ?? v.macro_categoria) setCategoriaSel({ macro: v.macro ?? v.macro_categoria, micro: v.micro ?? v.micro_categoria ?? null, color: gruppo?.color || FALLBACK_COLOR });
    setMetodo(normalizzaMetodo(v.modalita));
    setData(todayLocal());
  };

  const avviaDettatura = () => {
    if (!Riconoscimento) return;
    if (ascolto) { ricRef.current?.stop(); return; }
    const r = new Riconoscimento();
    r.lang = "it-IT";
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const testo = Array.from(e.results).map((x) => x[0].transcript).join(" ");
      setDettato(testo);
      if (e.results[e.results.length - 1].isFinal) {
        const d = interpretaDettatura(testo, members, todayLocal());
        if (d.tipo) setTipo(d.tipo);
        if (d.importo) setImporto(String(d.importo).replace(".", ","));
        if (d.personaId) setPersonaId(d.personaId);
        if (d.data) setData(d.data);
        if (d.voce) {
          const nota = storicoVoci.find((v) => v.voce.toLowerCase() === d.voce.toLowerCase())
            || storicoVoci.find((v) => v.voce.toLowerCase().startsWith(d.voce.toLowerCase()));
          setDescrizione(nota?.voce || d.voce);
          if (nota) {
            const gruppo = categorie.find((g) => g.macro === nota.macro);
            if (nota.macro) setCategoriaSel({ macro: nota.macro, micro: nota.micro, color: gruppo?.color || FALLBACK_COLOR });
            if (nota.modalita) setMetodo(nota.modalita);
            if (!d.importo && nota.importoTipico) setImporto(Number(nota.importoTipico).toFixed(2).replace(".", ","));
          }
        }
        vibra();
      }
    };
    r.onend = () => setAscolto(false);
    r.onerror = (e) => { setAscolto(false); if (e.error === "not-allowed") setError("Per dettare serve il permesso del microfono."); };
    ricRef.current = r;
    setDettato("");
    setAscolto(true);
    r.start();
  };
  useEffect(() => () => ricRef.current?.abort?.(), []);
  const applicaSeVoceNota = () => applicaVoce(descrizione);
  const applicaVoce = (voceDaApplicare) => {
    if (isEdit) return;
    const query = String(voceDaApplicare || "").trim().toLowerCase();
    const match = query && storicoVoci.find((v) => v.voce.toLowerCase() === query);
    if (match) { applicaStorico(match); return; }
    // Voce nuova: categoria (e metodo) della voce più simile, per parole in comune.
    if (query && !statoRef.current.categoriaSel) {
      const simile = categoriaPerParole(voceDaApplicare, storicoVoci.filter((v) => v.tipo === tipo));
      if (simile) {
        const gruppo = categorie.find((g) => g.macro === simile.macro);
        setCategoriaSel({ macro: simile.macro, micro: simile.micro, color: gruppo?.color || FALLBACK_COLOR });
        if (simile.modalita && !metodo) setMetodo(simile.modalita);
        setCategoriaProposta(simile.voce);
      }
    }
  };

  // Voce precompilata (es. dalla lista della spesa): appena lo storico è caricato, applica categoria e metodo.
  useEffect(() => {
    if (prefill?.voce && !existing && storicoVoci.length > 0) applicaSeVoceNota();
  }, [storicoVoci]); // eslint-disable-line


  // Accetta sia "12,50" che "12.50" (la tastiera italiana mette la virgola).
  const importoNum = parseFloat(String(importo).replace(",", "."));
  const importoValido = importoNum > 0 && personaId;

  // Lettura automatica dello scontrino: compila solo i campi ancora vuoti.
  const [lettura, setLettura] = useState(null); // { stato: "leggo"|"fatto"|"errore", pct, esito }
  const statoRef = useRef({});
  statoRef.current = { importo, descrizione, categoriaSel };
  const leggiScontrino = async (file) => {
    setLettura({ stato: "leggo", pct: 0 });
    try {
      const esito = await leggiFotoScontrino(file, { oggi: todayLocal(), onAvanzamento: (p) => setLettura({ stato: "leggo", pct: p }) });
      const { importo: imp, descrizione: desc } = statoRef.current;
      if (esito.importo && !imp) setImporto(esito.importo.toFixed(2).replace(".", ","));
      if (esito.data) setData(esito.data);
      if (esito.negozio && !desc.trim()) {
        setDescrizione(esito.negozio);
        applicaVoce(esito.negozio);
      }
      setLettura({ stato: esito.importo || esito.negozio || esito.data ? "fatto" : "errore", esito });
      if (esito.importo) vibra();
    } catch {
      setLettura({ stato: "errore" });
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isEdit) leggiScontrino(file);
    setUploadingReceipt(true);
    setError("");
    const path = `${workspace.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error: uploadError } = await supabase.storage.from("receipts").upload(path, file);
    setUploadingReceipt(false);
    if (uploadError) {
      setError("Upload scontrino fallito: " + uploadError.message);
      return;
    }
    setReceiptPath(path);
  };

  const handleRemoveReceipt = () => {
    setReceiptPath(null);
    setReceiptPreviewUrl(null);
  };

  // 730: se la categoria o la descrizione fanno pensare a una spesa detraibile, la proponiamo (finché non la tocchi tu).
  useEffect(() => {
    if (detraibileToccato.current || tipo !== "uscita") return;
    const suggerito = riconosciDetraibile({ tipo, voce: descrizione, macro_categoria: categoriaSel?.macro, micro_categoria: categoriaSel?.micro });
    detraibileProposto.current = !!suggerito;
    setDetraibile(suggerito);
  }, [tipo, descrizione, categoriaSel?.macro, categoriaSel?.micro]);

  const handleSave = async () => {
    if (!importoValido) return;
    setSaving(true);
    setError("");

    const payload = {
      workspace_id: workspace.id,
      member_id: personaId,
      date: data,
      mese: data.slice(0, 7),
      tipo,
      importo: Math.abs(importoNum),
      voce: descrizione || categoriaSel?.micro || categoriaSel?.macro || "Transazione",
      micro_categoria: categoriaSel?.micro || null,
      macro_categoria: categoriaSel?.macro || null,
      modalita: metodo,
      capitolo_id: capitoloId,
      receipt_url: receiptPath,
      detraibile: tipo === "uscita" ? detraibile : null,
      personale: tipo === "uscita" && divisioneAttiva ? personale : !!existing?.personale && tipo === "uscita",
    };

    const result = isEdit
      ? await supabase.from("transactions").update(payload).eq("id", existing.id)
      : await supabase.from("transactions").insert({ ...payload, created_by: user.id }).select("id").single();

    setSaving(false);
    if (result.error) {
      // Senza rete una spesa nuova non si perde: resta sul telefono e parte appena c'è connessione.
      if (!isEdit && erroreDiRete(result.error)) {
        accoda({ ...payload, created_by: user.id });
        showToast("Senza rete: la spesa è salvata sul telefono e verrà inviata appena torna la connessione", "success", { duration: 5000 });
        onSaved();
        return;
      }
      setError(erroreDiRete(result.error) ? "Senza rete: le modifiche si possono salvare solo con la connessione." : result.error.message);
      return;
    }
    invalidateTransactions();
    if (!isEdit) {
      notificaAltriMembri({
        workspaceId: workspace.id, escludiUserId: user.id, entityType: "transazione",
        title: `${member?.display_name || "Qualcuno"} ha registrato una transazione`,
        body: `${payload.tipo === "uscita" ? "-" : "+"}${Number(payload.importo).toFixed(2)} € · ${payload.voce}`,
        navigateTo: "/app/finanza",
      });
    }
    if (isEdit) {
      showToast("Transazione aggiornata");
    } else {
      // Subito dopo il salvataggio si può tornare indietro (tocco sbagliato, importo doppio…).
      const nuovoId = result.data?.id;
      showToast(`${payload.tipo === "uscita" ? "Spesa" : "Entrata"} salvata · ${euroPlain(payload.importo)}`, "success", nuovoId ? {
        actionLabel: "Annulla",
        onAction: async () => {
          const { error: e } = await supabase.from("transactions").delete().eq("id", nuovoId);
          if (e) { showToast("Non sono riuscito ad annullare: " + e.message, "error"); return; }
          showToast("Annullata");
          segnalaDatiCambiati();
        },
      } : undefined);
    }
    onSaved();

    // Dopo il salvataggio controlla i budget: se questa spesa fa superare una soglia lo dice subito.
    if (payload.tipo === "uscita" && payload.macro_categoria && payload.mese === currentMonthLocal()) {
      checkBudgetAlerts(workspace.id, user.id).then((avvisi) => {
        if (avvisi.length === 0) return;
        const peggiore = avvisi.reduce((a, b) => (b.soglia > a.soglia ? b : a));
        showToast(testoAvviso(peggiore), peggiore.soglia >= 100 ? "error" : "success", { duration: 5000 });
        segnalaDatiCambiati(); // aggiorna il contatore della campanella
      }).catch(() => { /* l'avviso è un extra: se fallisce la spesa è comunque salvata */ });
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setDeleting(true);
    setError("");
    const { error: delError } = await deleteWithUndo({ table: "transactions", id: existing.id, showToast, messaggio: "Transazione eliminata" });
    setDeleting(false);
    if (delError) {
      setError(delError.message);
      return;
    }
    onDeleted ? onDeleted() : onSaved();
  };

  const ieri = addDaysISO(todayLocal(), -1);
  const etichettaData = data === todayLocal() ? "oggi" : data === ieri ? "ieri" : `il ${data.split("-").reverse().join("/")}`;
  const coloreTipo = tipo === "uscita" ? C.red : C.green;

  return (
    <Sheet onClose={onClose} title={readOnly ? "Transazione" : isEdit ? "Modifica transazione" : tipo === "uscita" ? "Nuova spesa" : "Nuova entrata"} zIndex={zIndex}>
      {modoRipeti && (
        <Notice tone="info" icon={Repeat}>Copia della spesa del {existing.date.split("-").reverse().join("/")}: controlla l'importo e salva.</Notice>
      )}
      {readOnly && (
        <Notice tone="warning">Sola lettura: il tuo ruolo in questa casa non permette di modificare le transazioni.</Notice>
      )}
      <fieldset disabled={readOnly} style={{ border: "none", padding: 0, margin: 0, minWidth: 0, opacity: readOnly ? 0.75 : 1 }}>
        <Segmented value={tipo} onChange={setTipo} options={[
          { key: "uscita", label: "Uscita", icon: ArrowDownRight, color: C.red },
          { key: "entrata", label: "Entrata", icon: ArrowUpRight, color: C.green },
        ]} />

        {!existing && !prefill && !readOnly && (ultima || rapide.length > 0 || Riconoscimento) && (
          <div className="flex" style={{ gap: 8, overflowX: "auto", scrollbarWidth: "none", margin: "0 -4px 12px", padding: "0 4px" }}>
            {Riconoscimento && (
              <button type="button" onClick={avviaDettatura} aria-label={ascolto ? "Ferma la dettatura" : "Detta la spesa a voce"}
                className="flex items-center" style={{ flexShrink: 0, gap: 6, minHeight: 40, padding: "0 14px", borderRadius: 9999, border: `1px solid ${ascolto ? C.red : C.border}`, backgroundColor: ascolto ? C.red : C.panel2, color: ascolto ? C.onFill : C.text, fontSize: 14, fontWeight: 700 }}>
                <Mic size={16} />{ascolto ? "Ascolto…" : "Detta"}
              </button>
            )}
            {ultima && (
              <button type="button" onClick={() => compilaDa(ultima)} className="flex items-center"
                style={{ flexShrink: 0, gap: 6, minHeight: 40, padding: "0 14px", borderRadius: 9999, border: `1px solid ${C.border}`, backgroundColor: C.panel2, color: C.text, fontSize: 14, fontWeight: 600 }}>
                <RotateCcw size={15} style={{ color: C.purple }} />Rifai: {ultima.voce} {euroPlain(ultima.importo)}
              </button>
            )}
            {rapide.filter((r) => r.voce.toLowerCase() !== ultima?.voce?.trim().toLowerCase()).map((r) => (
              <button key={r.voce} type="button" onClick={() => compilaDa(r)} className="flex items-center"
                style={{ flexShrink: 0, gap: 6, minHeight: 40, padding: "0 14px", borderRadius: 9999, border: `1px solid ${C.border}`, backgroundColor: C.panel2, color: C.text, fontSize: 14, fontWeight: 600 }}>
                <Zap size={15} style={{ color: C.amber }} />{r.voce} {euroPlain(r.importoTipico)}
              </button>
            ))}
          </div>
        )}
        {(ascolto || dettato) && !existing && (
          <Hint style={{ marginBottom: 10 }}>{ascolto && !dettato ? `Dite per esempio: «12 euro e 50 supermercato ${members.find((m) => m.id === personaId)?.display_name || "Anna"}»` : `«${dettato}»`}</Hint>
        )}

        <AmountInput value={importo} onChange={setImporto} tono={tipo} autoFocus={!isEdit && !readOnly} />

        <Field label="Cosa" hint={!isEdit ? "scrivi e scegli dai suggerimenti" : undefined}>
          <div style={{ position: "relative" }}>
            <TextInput
              value={descrizione}
              onChange={(e) => { setDescrizione(e.target.value); setSuggerimentiAperti(true); }}
              onFocus={() => setSuggerimentiAperti(true)}
              onBlur={() => { applicaSeVoceNota(); setTimeout(() => setSuggerimentiAperti(false), 120); }}
              placeholder={tipo === "uscita" ? "Esselunga, benzina, farmacia" : "Stipendio, rimborso"}
              autoComplete="off"
            />
            {suggerimentiAperti && suggerimentiVoce.length > 0 && (
              <div role="listbox" style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, backgroundColor: C.panel, border: `1px solid ${C.border}`, borderRadius: 18, overflow: "hidden", zIndex: 5, boxShadow: "0 16px 32px rgba(8,6,30,0.4)" }}>
                {suggerimentiVoce.map((v) => (
                  <button key={v.voce} role="option" onMouseDown={(e) => {
                    e.preventDefault();
                    setDescrizione(v.voce);
                    applicaStorico(v, true);
                    setSuggerimentiAperti(false);
                  }} className="w-full flex items-center justify-between text-left" style={{ minHeight: 50, padding: "8px 16px", background: "none", border: "none", borderBottom: `1px solid ${C.border}`, gap: 10 }}>
                    <span className="truncate" style={{ fontSize: 15, color: C.text, fontWeight: 600 }}>{v.voce}</span>
                    {v.macro && <span className="truncate flex-shrink-0" style={{ fontSize: 13, color: C.muted }}>{v.micro || v.macro}{v.importoTipico ? ` · ${euroPlain(v.importoTipico)}` : ""}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </Field>

        <Field label="Categoria" hint={categoriaProposta ? `come "${categoriaProposta}"` : undefined}>
          <CategoriaPicker categorie={categorie} piuUsate={piuUsate} value={categoriaSel} onChange={(c) => { setCategoriaProposta(null); setCategoriaSel(c); }} loading={loadingRefs} />
        </Field>

        <Field label={tipo === "uscita" ? "Chi ha pagato" : "Chi ha ricevuto"}>
          {members.length === 0 && !loadingRefs
            ? <Hint>Nessun membro nella casa.</Hint>
            : <Chips value={personaId} onChange={(k) => k && setPersonaId(k)}
                options={members.map((m) => ({ key: m.id, label: m.display_name, color: m.colore || FALLBACK_COLOR, dot: true }))} />}
        </Field>

        <Field label="Come" hint="facoltativo">
          <Chips value={metodo} onChange={setMetodo} options={METODI.map((m) => ({ key: m.key, label: m.label, icon: m.icon }))} />
        </Field>

        <Field label="Quando">
          <div className="flex items-center" style={{ gap: 8 }}>
            <Chips value={data === todayLocal() ? "oggi" : data === ieri ? "ieri" : null}
              onChange={(k) => k && setData(k === "oggi" ? todayLocal() : ieri)}
              options={[{ key: "oggi", label: "Oggi" }, { key: "ieri", label: "Ieri" }]} />
            <TextInput type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} aria-label="Data" style={{ flex: 1, minWidth: 0 }} />
          </div>
        </Field>

        {tipo === "uscita" && (
          <Field label="Detraibile nel 730" hint={detraibile && detraibileProposto.current && !detraibileToccato.current ? "proposto dalla categoria" : "facoltativo"}>
            <Chips value={detraibile || "no"} onChange={(k) => { detraibileToccato.current = true; setDetraibile(!k || k === "no" ? null : k); }}
              options={[{ key: "no", label: "No" }, ...TIPI_DETRAZIONE.map((t) => ({ key: t.key, label: t.breve }))]} />
            {avvisoTracciabilita({ detraibile, modalita: METODI.find((m) => m.key === metodo)?.label || metodo, voce: descrizione, micro_categoria: categoriaSel?.micro }) && (
              <Hint tone="warning" style={{ marginTop: 6 }}>{avvisoTracciabilita({ detraibile, modalita: METODI.find((m) => m.key === metodo)?.label || metodo, voce: descrizione, micro_categoria: categoriaSel?.micro })}</Hint>
            )}
          </Field>
        )}

        {tipo === "uscita" && divisioneAttiva && (
          <div style={{ marginBottom: 12 }}>
            <Toggle checked={personale} onChange={setPersonale} label="Solo mia, non si divide"
              hint={personale ? "Non entra nei conti tra voi" : "Si divide con gli altri secondo le quote"} />
          </div>
        )}

        {capitoli.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <Toggle checked={usaCapitolo} onChange={(v) => { setUsaCapitolo(v); if (!v) setCapitoloId(null); }}
              label="Fa parte di un capitolo" hint="Un viaggio, un trasloco, un progetto: per vederne il totale a parte" />
            {usaCapitolo && (
              <Select value={capitoloId || ""} onChange={(e) => setCapitoloId(e.target.value || null)} aria-label="Capitolo">
                <option value="">Scegli il capitolo</option>
                {capitoli.map((c) => <option key={c.id} value={c.id}>{c.icona ? `${c.icona} ` : ""}{c.nome}</option>)}
              </Select>
            )}
          </div>
        )}

        <Field label="Scontrino" hint="facoltativo">
          <input ref={fileInputRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={handleFileChange} />
          {receiptPath ? (
            <div className="flex items-center gap-3" style={{ backgroundColor: C.panel2, border: `1px solid ${C.border}`, borderRadius: 16, padding: 8 }}>
              {receiptPreviewUrl
                ? <a href={receiptPreviewUrl} target="_blank" rel="noreferrer"><img src={receiptPreviewUrl} alt="Scontrino allegato" style={{ width: 52, height: 52, borderRadius: 12, objectFit: "cover" }} /></a>
                : <IconBubble icon={Paperclip} color={C.muted} size={52} />}
              <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>Scontrino allegato</span>
              <Button size="sm" variant="ghost" onClick={handleRemoveReceipt}>Rimuovi</Button>
            </div>
          ) : (
            <Button full icon={Camera} loading={uploadingReceipt} onClick={() => fileInputRef.current?.click()}>
              {uploadingReceipt ? "Caricamento…" : isEdit ? "Fotografa o allega" : "Fotografa: lo leggo io"}
            </Button>
          )}
          {lettura?.stato === "leggo" && (
            <Hint style={{ marginTop: 8 }}>Leggo lo scontrino… {Math.round((lettura.pct || 0) * 100)}%{!lettura.pct ? " (la prima volta scarico il necessario, un attimo)" : ""}</Hint>
          )}
          {lettura?.stato === "fatto" && (
            <Hint tone="ok" style={{ marginTop: 8 }}>
              Letto: {[lettura.esito.importo ? euroPlain(lettura.esito.importo) : null, lettura.esito.data ? dataBreve(lettura.esito.data) : null, lettura.esito.negozio].filter(Boolean).join(" · ")}. Controlla prima di salvare.
            </Hint>
          )}
          {lettura?.stato === "errore" && <Hint style={{ marginTop: 8 }}>Non riesco a leggerlo bene: compila a mano, lo scontrino resta allegato.</Hint>}
        </Field>
      </fieldset>

      {error && <Notice tone="danger">{error}</Notice>}

      {!readOnly && (
        <div style={{ position: "sticky", bottom: -24, padding: "14px 0 24px", marginBottom: -24, background: `linear-gradient(to top, ${C.panel} 80%, transparent)` }}>
          {importoValido && (
            <div style={{ fontSize: 13, color: C.muted, textAlign: "center", marginBottom: 8 }}>
              <span style={{ color: coloreTipo, fontWeight: 700 }}>{tipo === "uscita" ? "−" : "+"}{euroPlain(importoNum)}</span>
              {categoriaSel ? ` in ${categoriaSel.micro || categoriaSel.macro}` : ""}
              {members.find((m) => m.id === personaId) ? ` · ${members.find((m) => m.id === personaId).display_name}` : ""} · {etichettaData}
            </div>
          )}
          <Button variant="primary" full onClick={handleSave} disabled={!importoValido} loading={saving}>
            {saving ? "Salvataggio…" : isEdit ? "Salva modifiche" : tipo === "uscita" ? "Salva spesa" : "Salva entrata"}
          </Button>
          {!importoValido && <Hint style={{ textAlign: "center", marginTop: 8 }}>Inserisci l'importo per salvare.</Hint>}
          {isEdit && (
            <div className="flex" style={{ gap: 8, marginTop: 10 }}>
              <Button full icon={Repeat} onClick={() => { setModoRipeti(true); setData(todayLocal()); setReceiptPath(null); setConfirmDelete(false); setError(""); }}>Ripeti oggi</Button>
              <Button full icon={Trash2} variant={confirmDelete ? "danger-solid" : "danger"} onClick={handleDelete} loading={deleting}>
                {confirmDelete ? "Conferma" : "Elimina"}
              </Button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
