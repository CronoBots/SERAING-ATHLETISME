-- Notifications de Seraing Athlétisme. Projet Supabase partagé avec d'autres applications : tout porte le préfixe sa_.
-- Les tables sont fermées (RLS sans règle) ; le téléphone ne passe que par les fonctions ci-dessous, le robot par la
-- fonction Edge sa-robot. Un athlète suivi est une empreinte, jamais un nom.
create table public.sa_push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  athletes text[] not null default '{}',
  groups text[] not null default '{}',
  kinds text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.sa_push_sent (key text primary key, sent_at timestamptz not null default now());
create table public.sa_push_problems (
  id bigint generated always as identity primary key,
  stage text not null, detail text, device text, created_at timestamptz not null default now()
);
create table public.sa_settings (name text primary key, value text not null);

alter table public.sa_push_subscriptions enable row level security;
alter table public.sa_push_sent enable row level security;
alter table public.sa_push_problems enable row level security;
alter table public.sa_settings enable row level security;
revoke all on public.sa_push_subscriptions, public.sa_push_sent, public.sa_push_problems, public.sa_settings from anon, authenticated;
grant all on public.sa_push_subscriptions, public.sa_push_sent, public.sa_push_problems, public.sa_settings to service_role;

create function public.sa_push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_athletes text[], p_groups text[], p_kinds text[])
returns void language plpgsql security definer set search_path to '' as $$
begin
  -- Seulement les services de notification des navigateurs : le robot n'écrit nulle part ailleurs
  if p_endpoint is null or length(p_endpoint) > 1000
     or p_endpoint !~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'
     or coalesce(length(p_p256dh), 999) > 200 or coalesce(length(p_auth), 999) > 100
     or coalesce(array_length(p_athletes, 1), 0) > 200
     or exists (select 1 from unnest(coalesce(p_athletes, '{}')) a where a is null or a !~ '^[0-9a-f]{24}$')
     or not (coalesce(p_groups, '{}') <@ array['KAN','BEN','PUP','MIN','CAD','SCO','JUN','ESP','SEN','MAS'])
     or not (coalesce(p_kinds, '{}') <@ array['results','podium','club','cross','training-eve','training-day']) then
    raise exception 'abonnement invalide';
  end if;
  if (select count(*) from public.sa_push_subscriptions) >= 5000
     and not exists (select 1 from public.sa_push_subscriptions where endpoint = p_endpoint) then
    raise exception 'trop d''abonnements';
  end if;
  insert into public.sa_push_subscriptions (endpoint, p256dh, auth, athletes, groups, kinds)
  values (p_endpoint, p_p256dh, p_auth, coalesce(p_athletes, '{}'), coalesce(p_groups, '{}'), coalesce(p_kinds, '{}'))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, athletes = excluded.athletes,
    groups = excluded.groups, kinds = excluded.kinds, updated_at = now();
end $$;

create function public.sa_push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path to '' as $$
  delete from public.sa_push_subscriptions where endpoint = p_endpoint;
$$;

-- Échec d'activation : étape et erreur du navigateur, sans nom ni adresse. Gardé 60 jours.
create function public.sa_push_report(p_stage text, p_detail text, p_device text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if (select count(*) from public.sa_push_problems where created_at > now() - interval '1 hour') >= 200 then return; end if;
  insert into public.sa_push_problems (stage, detail, device) values (left(coalesce(p_stage, ''), 40), left(p_detail, 300), left(p_device, 300));
  delete from public.sa_push_problems where created_at < now() - interval '60 days';
end $$;

revoke all on function public.sa_push_subscribe(text, text, text, text[], text[], text[]), public.sa_push_unsubscribe(text), public.sa_push_report(text, text, text) from public;
grant execute on function public.sa_push_subscribe(text, text, text, text[], text[], text[]), public.sa_push_unsubscribe(text), public.sa_push_report(text, text, text) to anon, authenticated;
