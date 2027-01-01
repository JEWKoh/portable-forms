-- Step 2: the history table (D-25, D-26). Built like pf_answers: ids use collate "C" so the order is the same as in MongoDB (D-15).
CREATE TABLE pf_history (
  id text COLLATE "C" PRIMARY KEY,
  form_id text COLLATE "C",
  revision integer NOT NULL,
  created_seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  doc jsonb NOT NULL
);
CREATE INDEX pf_history_form_seq ON pf_history (form_id, created_seq DESC);
