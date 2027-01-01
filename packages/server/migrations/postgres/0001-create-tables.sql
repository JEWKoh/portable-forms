-- Step 1: the three tables of the store (D-04). Ids use collate "C" so the order is the same as in MongoDB (D-15).
CREATE TABLE pf_forms (
  id text COLLATE "C" PRIMARY KEY,
  form_id text COLLATE "C",
  revision integer NOT NULL,
  created_seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  doc jsonb NOT NULL
);

CREATE TABLE pf_versions (
  id text COLLATE "C" PRIMARY KEY,
  form_id text COLLATE "C",
  revision integer NOT NULL,
  created_seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  doc jsonb NOT NULL
);
CREATE INDEX pf_versions_form_seq ON pf_versions (form_id, created_seq DESC);

CREATE TABLE pf_answers (
  id text COLLATE "C" PRIMARY KEY,
  form_id text COLLATE "C",
  revision integer NOT NULL,
  created_seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  doc jsonb NOT NULL
);
CREATE INDEX pf_answers_form_seq ON pf_answers (form_id, created_seq DESC);
