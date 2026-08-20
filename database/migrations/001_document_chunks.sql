-- Run once in the Supabase SQL Editor before indexing chunks.
create extension if not exists vector with schema extensions;

create table if not exists public.document_chunks (
  chunk_id text primary key,
  document_id text not null,
  document_title text not null,
  category text not null,
  source_file_name text not null,
  source_sha256 text not null,
  page_number integer not null check (page_number > 0),
  extraction_method text not null,
  text text not null,
  character_count integer not null check (character_count > 0),
  embedding extensions.vector(384) not null,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.document_chunks enable row level security;

create or replace function public.match_document_chunks(
  query_embedding extensions.vector(384),
  match_count integer default 5
)
returns table (
  chunk_id text, document_id text, document_title text, category text,
  source_file_name text, page_number integer, extraction_method text,
  text text, similarity real
)
language sql stable set search_path = public, extensions
as $$
  select chunk_id, document_id, document_title, category, source_file_name,
    page_number, extraction_method, text,
    (1 - (embedding <=> query_embedding))::real as similarity
  from public.document_chunks
  order by embedding <=> query_embedding
  limit least(greatest(match_count, 1), 10);
$$;
