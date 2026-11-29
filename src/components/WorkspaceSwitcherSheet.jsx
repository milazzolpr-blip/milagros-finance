import React, { useState } from "react";
import { Check, Plus } from "lucide-react";
import { C } from "../theme";
import { Sheet } from "./ui";
import { Field, TextInput, Chips, Button, Notice, Hint, ListGroup, ListRow } from "./ds";

const SCOPI = [
  { key: "famiglia", label: "Famiglia" },
  { key: "business", label: "Attività / lavoro" },
  { key: "gruppo", label: "Gruppo" },
  { key: "altro", label: "Altro" },
];

export default function WorkspaceSwitcherSheet({ workspaces, currentWorkspaceId, onSwitch, onCreate, onClose }) {
  const [creating, setCreating] = useState(false);
  const [nome, setNome] = useState("");
  const [scopo, setScopo] = useState("famiglia");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleCreate = async () => {
    if (!nome.trim()) return;
    setSaving(true);
    setError("");
    try {
      await onCreate(nome.trim(), scopo);
      onClose();
    } catch (e) {
      setError(e.message);
    }
    setSaving(false);
  };

  if (creating) {
    return (
      <Sheet onClose={() => setCreating(false)} title="Nuova casa">
        <Hint style={{ marginBottom: 16 }}>Uno spazio separato, con i suoi membri, categorie e movimenti: utile per un'attività o per la casa dei nonni.</Hint>
        <Field label="Nome">
          <TextInput value={nome} onChange={(e) => setNome(e.target.value)} placeholder="La mia attività" autoFocus />
        </Field>
        <Field label="Per cosa">
          <Chips value={scopo} onChange={(k) => k && setScopo(k)} options={SCOPI.map((x) => ({ key: x.key, label: x.label }))} />
        </Field>
        {error && <Notice tone="danger">{error}</Notice>}
        <Button variant="primary" full onClick={handleCreate} disabled={!nome.trim()} loading={saving}>Crea</Button>
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose} title="Le tue case">
      <ListGroup style={{ marginBottom: 12 }}>
        {workspaces.map((w) => {
          const active = w.id === currentWorkspaceId;
          return (
            <ListRow key={w.id} onClick={() => { onSwitch(w.id); onClose(); }} chevron={false}
              leading={<img src="/icon-192.png" alt="" style={{ width: 40, height: 40, borderRadius: 12, opacity: active ? 1 : 0.7 }} />}
              title={w.nome} subtitle={`${w._membership?.display_name || ""} · ${w._membership?.role === "admin" ? "Admin" : w._membership?.role === "reader" ? "Sola lettura" : "Membro"}`}
              right={active ? <Check size={20} style={{ color: C.purple }} /> : null} />
          );
        })}
      </ListGroup>
      <Button full variant="ghost" icon={Plus} onClick={() => setCreating(true)}>Nuova casa</Button>
    </Sheet>
  );
}
