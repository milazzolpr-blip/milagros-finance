-- Unifica i nomi dei metodi di pagamento (già eseguita il 28/11/2026: 765 righe).
-- Nomi ufficiali: Contanti, Bancomat, Bonifico, PayPal, Google Pay, Conto Corrente
-- (vedi src/lib/metodiPagamento.js). F24, Carta di Credito, Finanziamento restano com'erano.
with mappa(da, a) as (values
  ('Cash','Contanti'),('Contati','Contanti'),
  ('G Pay','Google Pay'),
  ('C/C','Conto Corrente'),
  ('Paypal','PayPal'),
  ('Bancomt','Bancomat'),
  ('Bonificio','Bonifico'),('Bonifico Bancario','Bonifico')
)
update public.transactions t set modalita = m.a
from mappa m where t.modalita = m.da;
