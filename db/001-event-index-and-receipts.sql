begin;

create table if not exists event_dashboard_index (
  account_id text not null,
  scope_key text not null,
  root_id text,
  events jsonb,
  synced_at timestamptz,
  refresh_id uuid,
  refresh_until timestamptz,
  retry_after timestamptz,
  primary key (account_id, scope_key),
  check (events is null or jsonb_typeof(events) = 'array')
);

create table if not exists reimbursement_folders (
  event_id text primary key,
  drive_folder_id text not null unique,
  confirmed boolean not null
);

create table if not exists reimbursement_receipts (
  event_id text not null references reimbursement_folders (event_id),
  upload_id uuid not null,
  expense_id text not null,
  drive_file_id text not null unique,
  uploader_id text not null,
  filename text not null,
  content_type text not null,
  size_bytes integer not null check (size_bytes between 1 and 4000000),
  content_sha256 text not null,
  created_at timestamptz not null default now(),
  uploaded_at timestamptz,
  primary key (event_id, upload_id)
);

commit;
