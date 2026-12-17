-- MemoKit organization catalog and safe collection removal.

alter table public.technologies
  add column if not exists color text
  check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');

insert into public.categories (
  owner_id, name, slug, description, icon_key, color, is_system, position
)
values
  (null, 'Frontend', 'frontend', 'Technologies pour les interfaces web.', 'PanelsTopLeft', '#6674DC', true, 10),
  (null, 'Backend', 'backend', 'Technologies pour les serveurs et services.', 'Server', '#36A780', true, 20),
  (null, 'Full-Stack', 'full-stack', 'Technologies couvrant plusieurs couches applicatives.', 'Layers3', '#9271D2', true, 30),
  (null, 'Mobile', 'mobile', 'Technologies de développement mobile.', 'Smartphone', '#D77B91', true, 40),
  (null, 'Bases de données', 'bases-de-donnees', 'Systèmes de stockage et services de données.', 'Database', '#D39C4C', true, 50),
  (null, 'DevOps et Infrastructure', 'devops-infrastructure', 'Outils de déploiement, infrastructure et opérations.', 'Container', '#438BB5', true, 60),
  (null, 'Langages de programmation', 'langages-de-programmation', 'Langages et environnements de programmation.', 'Braces', '#6674DC', true, 70),
  (null, 'Outils de développement', 'outils-de-developpement', 'Outils et services du quotidien développeur.', 'Wrench', '#36A780', true, 80),
  (null, 'Intelligence artificielle', 'intelligence-artificielle', 'Frameworks et outils d’intelligence artificielle.', 'BrainCircuit', '#9271D2', true, 90),
  (null, 'Design et UI/UX', 'design-ui-ux', 'Outils de conception d’interfaces et d’expériences.', 'Paintbrush', '#D77B91', true, 100),
  (null, 'Sécurité', 'securite', 'Outils et pratiques de sécurité applicative.', 'ShieldCheck', '#438BB5', true, 110),
  (null, 'Autres technologies', 'autres-technologies', 'Technologies qui ne relèvent pas des autres catégories.', 'Boxes', '#858DA0', true, 120)
on conflict (owner_id, slug) do nothing;

insert into public.technologies (
  owner_id, category_id, name, slug, description, icon_key, color, is_system, position
)
select
  null, category.id, technology.name, technology.slug, technology.description,
  technology.icon_key, technology.color, true, technology.position
from (values
  ('frontend', 'HTML', 'html', 'Langage de balisage pour structurer les pages web.', 'Code2', '#E44D26', 10),
  ('frontend', 'CSS', 'css', 'Langage de feuilles de style pour le web.', 'Paintbrush', '#264DE4', 20),
  ('frontend', 'JavaScript', 'javascript', 'Langage de programmation du web.', 'FileCode2', '#F0DB4F', 30),
  ('frontend', 'TypeScript', 'typescript', 'JavaScript avec une vérification statique des types.', 'FileCode2', '#3178C6', 40),
  ('frontend', 'React', 'react', 'Bibliothèque pour construire des interfaces utilisateur.', 'Atom', '#61DAFB', 50),
  ('frontend', 'Next.js', 'nextjs', 'Framework React pour les applications web.', 'PanelsTopLeft', '#111827', 60),
  ('frontend', 'Vue.js', 'vuejs', 'Framework progressif pour les interfaces utilisateur.', 'PanelsTopLeft', '#42B883', 70),
  ('frontend', 'Angular', 'angular', 'Framework web développé par Google.', 'PanelsTopLeft', '#DD0031', 80),
  ('frontend', 'Svelte', 'svelte', 'Framework de composants compilé.', 'PanelsTopLeft', '#FF3E00', 90),
  ('frontend', 'Tailwind CSS', 'tailwind-css', 'Framework CSS utilitaire.', 'Wind', '#06B6D4', 100),
  ('backend', 'Node.js', 'nodejs', 'Environnement JavaScript côté serveur.', 'Server', '#339933', 10),
  ('backend', 'Express.js', 'expressjs', 'Framework web minimaliste pour Node.js.', 'Server', '#555555', 20),
  ('backend', 'NestJS', 'nestjs', 'Framework Node.js pour applications serveur structurées.', 'Server', '#E0234E', 30),
  ('backend', 'PHP', 'php', 'Langage de script généraliste adapté au web.', 'FileCode2', '#777BB4', 40),
  ('backend', 'Laravel', 'laravel', 'Framework web pour PHP.', 'Server', '#FF2D20', 50),
  ('backend', 'Symfony', 'symfony', 'Framework PHP et composants réutilisables.', 'Server', '#111827', 60),
  ('backend', 'Python', 'python', 'Langage de programmation polyvalent.', 'FileCode2', '#3776AB', 70),
  ('backend', 'Django', 'django', 'Framework web Python.', 'Server', '#092E20', 80),
  ('backend', 'FastAPI', 'fastapi', 'Framework Python pour créer des API.', 'Server', '#009688', 90),
  ('backend', 'Java', 'java', 'Langage de programmation généraliste.', 'FileCode2', '#ED8B00', 100),
  ('backend', 'Spring Boot', 'spring-boot', 'Framework pour applications Java autonomes.', 'Server', '#6DB33F', 110),
  ('bases-de-donnees', 'PostgreSQL', 'postgresql', 'Système de gestion de base de données relationnelle.', 'Database', '#4169E1', 10),
  ('bases-de-donnees', 'MySQL', 'mysql', 'Système de gestion de base de données relationnelle.', 'Database', '#4479A1', 20),
  ('bases-de-donnees', 'MongoDB', 'mongodb', 'Base de données documentaire.', 'Database', '#47A248', 30),
  ('bases-de-donnees', 'Redis', 'redis', 'Stockage de données en mémoire.', 'Database', '#DC382D', 40),
  ('bases-de-donnees', 'SQLite', 'sqlite', 'Moteur de base de données relationnelle embarqué.', 'Database', '#003B57', 50),
  ('bases-de-donnees', 'Supabase', 'supabase', 'Plateforme de développement basée sur PostgreSQL.', 'Database', '#3ECF8E', 60),
  ('bases-de-donnees', 'Firebase', 'firebase', 'Plateforme applicative de Google.', 'Database', '#FFCA28', 70),
  ('mobile', 'React Native', 'react-native', 'Framework React pour applications mobiles natives.', 'Smartphone', '#61DAFB', 10),
  ('mobile', 'Flutter', 'flutter', 'Framework multiplateforme de Google.', 'Smartphone', '#02569B', 20),
  ('mobile', 'Kotlin', 'kotlin', 'Langage pour applications Android et multiplateformes.', 'Smartphone', '#7F52FF', 30),
  ('mobile', 'Swift', 'swift', 'Langage de programmation des plateformes Apple.', 'Smartphone', '#F05138', 40),
  ('devops-infrastructure', 'Git', 'git', 'Système distribué de gestion de versions.', 'GitBranch', '#F05032', 10),
  ('devops-infrastructure', 'GitHub', 'github', 'Plateforme d’hébergement de code et de collaboration.', 'GitBranch', '#181717', 20),
  ('devops-infrastructure', 'Docker', 'docker', 'Plateforme de conteneurisation.', 'Container', '#2496ED', 30),
  ('devops-infrastructure', 'Linux', 'linux', 'Famille de systèmes d’exploitation libres.', 'Terminal', '#FCC624', 40),
  ('devops-infrastructure', 'Nginx', 'nginx', 'Serveur web et reverse proxy.', 'Server', '#009639', 50),
  ('devops-infrastructure', 'Vercel', 'vercel', 'Plateforme de déploiement web.', 'Cloud', '#111827', 60),
  ('devops-infrastructure', 'AWS', 'aws', 'Plateforme de services cloud d’Amazon.', 'Cloud', '#FF9900', 70),
  ('langages-de-programmation', 'Go', 'go', 'Langage compilé conçu par Google.', 'FileCode2', '#00ADD8', 10),
  ('langages-de-programmation', 'Rust', 'rust', 'Langage compilé axé sur la sûreté mémoire.', 'FileCode2', '#DEA584', 20),
  ('langages-de-programmation', 'C#', 'c-sharp', 'Langage de programmation de la plateforme .NET.', 'FileCode2', '#68217A', 30),
  ('langages-de-programmation', 'C++', 'cpp', 'Langage de programmation compilé généraliste.', 'FileCode2', '#00599C', 40),
  ('langages-de-programmation', 'Ruby', 'ruby', 'Langage de programmation dynamique.', 'FileCode2', '#CC342D', 50),
  ('langages-de-programmation', 'Bash', 'bash', 'Interpréteur et langage de scripts shell.', 'Terminal', '#4EAA25', 60),
  ('outils-de-developpement', 'Visual Studio Code', 'visual-studio-code', 'Éditeur de code source.', 'Code2', '#007ACC', 10),
  ('outils-de-developpement', 'Postman', 'postman', 'Outil de conception et de test d’API.', 'Wrench', '#FF6C37', 20),
  ('intelligence-artificielle', 'TensorFlow', 'tensorflow', 'Plateforme open source de machine learning.', 'BrainCircuit', '#FF6F00', 10),
  ('intelligence-artificielle', 'PyTorch', 'pytorch', 'Framework open source de machine learning.', 'BrainCircuit', '#EE4C2C', 20),
  ('design-ui-ux', 'Figma', 'figma', 'Outil collaboratif de conception d’interfaces.', 'Paintbrush', '#F24E1E', 10),
  ('securite', 'OWASP ZAP', 'owasp-zap', 'Outil open source de test de sécurité des applications web.', 'ShieldCheck', '#00549E', 10)
) as technology(category_slug, name, slug, description, icon_key, color, position)
join public.categories category
  on category.slug = technology.category_slug
 and category.owner_id is null
 and category.is_system
on conflict (owner_id, slug) do nothing;

create table if not exists public.user_technologies (
  owner_id uuid not null references auth.users(id) on delete cascade,
  technology_id uuid not null references public.technologies(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (owner_id, technology_id)
);

alter table public.user_technologies enable row level security;

drop policy if exists user_technologies_select_own on public.user_technologies;
create policy user_technologies_select_own on public.user_technologies for select to authenticated
  using (owner_id = (select auth.uid()));
drop policy if exists user_technologies_insert_official on public.user_technologies;
create policy user_technologies_insert_official on public.user_technologies for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1
        from public.technologies technology
       where technology.id = user_technologies.technology_id
         and technology.owner_id is null
         and technology.is_system
         and technology.is_active
         and technology.deleted_at is null
    )
  );
drop policy if exists user_technologies_delete_own on public.user_technologies;
create policy user_technologies_delete_own on public.user_technologies for delete to authenticated
  using (owner_id = (select auth.uid()));

grant select, insert, delete on public.user_technologies to authenticated;

-- Preserve access for any existing memo that already references an official technology.
insert into public.user_technologies (owner_id, technology_id)
select distinct memo.owner_id, memo.technology_id
  from public.memos memo
  join public.technologies technology on technology.id = memo.technology_id
 where technology.owner_id is null
   and technology.is_system
on conflict (owner_id, technology_id) do nothing;

create or replace function public.soft_delete_memo_collection(p_collection_id uuid)
returns boolean
language plpgsql
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Authentication required.';
  end if;

  perform 1
    from public.collections
   where id = p_collection_id
     and owner_id = auth.uid()
     and deleted_at is null
   for update;

  if not found then
    return false;
  end if;

  update public.memos
     set collection_id = null
   where collection_id = p_collection_id
     and owner_id = auth.uid();

  update public.collections
     set deleted_at = statement_timestamp()
   where id = p_collection_id
     and owner_id = auth.uid()
     and deleted_at is null;

  return true;
end;
$$;

revoke all on function public.soft_delete_memo_collection(uuid) from public, anon;
grant execute on function public.soft_delete_memo_collection(uuid) to authenticated;
