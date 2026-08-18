-- Migration unit 1: schema_changes
-- Transaction mode: transactional
-- Boundary reason: default

SET check_function_bodies = false;

DROP EXTENSION pg_net;

CREATE EXTENSION pg_cron WITH SCHEMA pg_catalog;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT DELETE, INSERT, SELECT, UPDATE ON TABLES TO anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, USAGE ON SEQUENCES TO anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON ROUTINES TO anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT DELETE, INSERT, SELECT, UPDATE ON TABLES TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, USAGE ON SEQUENCES TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON ROUTINES TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT DELETE, INSERT, SELECT, UPDATE ON TABLES TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, USAGE ON SEQUENCES TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON ROUTINES TO service_role;

CREATE FUNCTION public.current_app_role()
  RETURNS text
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select
    case
      when role in ('Manager', 'Accountant', 'Admin') then role
      else app_role
    end
  from public.employees
  where auth_user_id = auth.uid()
  limit 1;
$function$;

GRANT ALL ON FUNCTION public.current_app_role() TO anon;

GRANT ALL ON FUNCTION public.current_app_role() TO authenticated;

GRANT ALL ON FUNCTION public.current_app_role() TO service_role;

CREATE FUNCTION public.current_employee_id()
  RETURNS uuid
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select id
  from public.employees
  where auth_user_id = auth.uid()
  limit 1;
$function$;

GRANT ALL ON FUNCTION public.current_employee_id() TO anon;

GRANT ALL ON FUNCTION public.current_employee_id() TO authenticated;

GRANT ALL ON FUNCTION public.current_employee_id() TO service_role;

CREATE FUNCTION public.current_employee_rank()
  RETURNS integer
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select public.workradar_role_rank(role)
  from public.employees
  where auth_user_id = auth.uid()
  limit 1;
$function$;

GRANT ALL ON FUNCTION public.current_employee_rank() TO anon;

GRANT ALL ON FUNCTION public.current_employee_rank() TO authenticated;

GRANT ALL ON FUNCTION public.current_employee_rank() TO service_role;

CREATE FUNCTION public.current_employee_role()
  RETURNS text
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select role
  from public.employees
  where auth_user_id = auth.uid()
  limit 1;
$function$;

GRANT ALL ON FUNCTION public.current_employee_role() TO anon;

GRANT ALL ON FUNCTION public.current_employee_role() TO authenticated;

GRANT ALL ON FUNCTION public.current_employee_role() TO service_role;

CREATE FUNCTION public.generate_recurring_tasks()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  schedule public.recurring_tasks%rowtype;
  due_to_generate date;
  generated_task_id uuid;
  safety_counter integer;
begin
  for schedule in
    select *
    from public.recurring_tasks
    where active = true
      and next_due_date <=
          current_date + generate_days_before
    order by next_due_date
    for update
  loop
    due_to_generate := schedule.next_due_date;
    safety_counter := 0;

    while
      due_to_generate <=
        current_date + schedule.generate_days_before
      and safety_counter < 60
    loop
      generated_task_id := null;

      insert into public.tasks (
        client_id,
        title,
        description,
        assigned_to,
        priority,
        status,
        task_type,
        due_date,
        estimated_hours,
        recurring_template_id,
        recurring_due_date
      )
      values (
        schedule.client_id,
        schedule.title,
        schedule.description,
        schedule.assigned_to,
        schedule.priority,
        'Not Started',
        schedule.task_type,
        due_to_generate,
        schedule.estimated_hours,
        schedule.id,
        due_to_generate
      )
      on conflict (
        recurring_template_id,
        recurring_due_date
      )
      where recurring_template_id is not null
      do nothing
      returning id into generated_task_id;

      if generated_task_id is not null then
        insert into public.activity (
          task_id,
          employee_id,
          action
        )
        values (
          generated_task_id,
          null,
          'Recurring task created automatically'
        );
      end if;

      due_to_generate :=
        case schedule.recurrence
          when 'Weekly'
            then due_to_generate + 7
          when 'Monthly'
            then (due_to_generate + interval '1 month')::date
          when 'Quarterly'
            then (due_to_generate + interval '3 months')::date
          when 'Yearly'
            then (due_to_generate + interval '1 year')::date
          else due_to_generate + 1
        end;

      safety_counter := safety_counter + 1;
    end loop;

    update public.recurring_tasks
    set
      next_due_date = due_to_generate,
      updated_at = now()
    where id = schedule.id;
  end loop;
end;
$function$;

REVOKE ALL ON FUNCTION public.generate_recurring_tasks() FROM PUBLIC;

GRANT ALL ON FUNCTION public.generate_recurring_tasks() TO service_role;

CREATE FUNCTION public.workradar_role_rank (
  role_name text
)
  RETURNS integer
  LANGUAGE sql
  IMMUTABLE
  AS $function$
  select case
    when role_name = 'Admin' then 4
    when role_name = 'Manager' then 3
    when role_name = 'Accountant' then 2
    else 1
  end;
$function$;

GRANT ALL ON FUNCTION public.workradar_role_rank(text) TO anon;

GRANT ALL ON FUNCTION public.workradar_role_rank(text) TO authenticated;

GRANT ALL ON FUNCTION public.workradar_role_rank(text) TO service_role;

CREATE TABLE public.activity (
  id          uuid                     DEFAULT gen_random_uuid() NOT NULL,
  task_id     uuid,
  employee_id uuid,
  action      text                     NOT NULL,
  created_at  timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.activity
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.activity
  ADD CONSTRAINT activity_pkey PRIMARY KEY (id);

GRANT ALL ON public.activity TO anon;

GRANT ALL ON public.activity TO authenticated;

GRANT ALL ON public.activity TO service_role;

CREATE POLICY "Authenticated users create activity" ON public.activity
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Managers and accountants read all activity" ON public.activity
  FOR SELECT
  TO authenticated
  USING ((public.current_app_role() = ANY (ARRAY['Manager'::text, 'Accountant'::text])));

CREATE TABLE public.clients (
  id             uuid                     DEFAULT gen_random_uuid() NOT NULL,
  name           text                     NOT NULL,
  contact_person text,
  contact_number text,
  email          text,
  status         text                     DEFAULT 'Active'::text NOT NULL,
  created_at     timestamp with time zone DEFAULT now() NOT NULL,
  notes          text
);

ALTER TABLE public.clients
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.clients
  ADD CONSTRAINT clients_pkey PRIMARY KEY (id);

GRANT ALL ON public.clients TO anon;

GRANT ALL ON public.clients TO authenticated;

GRANT ALL ON public.clients TO service_role;

CREATE POLICY "All authenticated users read clients" ON public.clients
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Managers accountants and admins manage clients" ON public.clients
  TO authenticated
  USING ((public.current_app_role() = ANY (ARRAY['Manager'::text, 'Accountant'::text, 'Admin'::text])))
  WITH CHECK ((public.current_app_role() = ANY (ARRAY['Manager'::text, 'Accountant'::text, 'Admin'::text])));

CREATE TABLE public.employees (
  id                     uuid                     DEFAULT gen_random_uuid() NOT NULL,
  name                   text                     NOT NULL,
  email                  text,
  role                   text                     DEFAULT 'Staff'::text NOT NULL,
  status                 text                     DEFAULT 'Active'::text NOT NULL,
  created_at             timestamp with time zone DEFAULT now() NOT NULL,
  auth_user_id           uuid,
  app_role               text                     DEFAULT 'Staff'::text NOT NULL,
  account_setup_complete boolean                  DEFAULT false NOT NULL
);

ALTER TABLE public.employees
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.employees
  ADD CONSTRAINT employees_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employees
  ADD CONSTRAINT employees_email_key UNIQUE (email);

ALTER TABLE public.employees
  ADD CONSTRAINT employees_pkey PRIMARY KEY (id);

ALTER TABLE public.activity
  ADD CONSTRAINT activity_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.employees(id) ON DELETE SET NULL;

GRANT ALL ON public.employees TO anon;

GRANT ALL ON public.employees TO authenticated;

GRANT ALL ON public.employees TO service_role;

CREATE INDEX employees_auth_user_id_idx ON public.employees (auth_user_id);

CREATE POLICY "Admins managers accountants read employees" ON public.employees
  FOR SELECT
  TO authenticated
  USING (((auth_user_id = auth.uid()) OR (public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text]))));

CREATE POLICY "Higher roles insert lower employees" ON public.employees
  FOR INSERT
  TO authenticated
  WITH
    CHECK
    (((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])) AND (public.current_employee_rank() > public.workradar_role_rank(role))));

CREATE POLICY "Higher roles update lower employees" ON public.employees
  FOR UPDATE
  TO authenticated
  USING
    (((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])) AND (public.current_employee_rank() > public.workradar_role_rank(ROLE))))
  WITH
    CHECK
    (((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])) AND (public.current_employee_rank() > public.workradar_role_rank(role))));

CREATE TABLE public.recurring_tasks (
  id                   uuid                     DEFAULT gen_random_uuid() NOT NULL,
  client_id            uuid                     NOT NULL,
  assigned_to          uuid,
  title                text                     NOT NULL,
  description          text,
  priority             text                     DEFAULT 'Normal'::text NOT NULL,
  task_type            text                     DEFAULT 'Computer'::text NOT NULL,
  estimated_hours      numeric(6,2)             DEFAULT 1 NOT NULL,
  recurrence           text                     NOT NULL,
  next_due_date        date                     NOT NULL,
  generate_days_before integer                  DEFAULT 14 NOT NULL,
  active               boolean                  DEFAULT true NOT NULL,
  created_by           uuid,
  created_at           timestamp with time zone DEFAULT now() NOT NULL,
  updated_at           timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.recurring_tasks
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.recurring_tasks
  ADD CONSTRAINT recurring_tasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE public.recurring_tasks
  ADD CONSTRAINT recurring_tasks_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE public.recurring_tasks
  ADD CONSTRAINT recurring_tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE public.recurring_tasks
  ADD CONSTRAINT recurring_tasks_generate_days_before_check CHECK (generate_days_before >= 0 AND generate_days_before <= 90);

ALTER TABLE public.recurring_tasks
  ADD CONSTRAINT recurring_tasks_pkey PRIMARY KEY (id);

ALTER TABLE public.recurring_tasks
  ADD CONSTRAINT recurring_tasks_recurrence_check CHECK (recurrence = ANY (ARRAY['Weekly'::text, 'Monthly'::text, 'Quarterly'::text, 'Yearly'::text]));

GRANT ALL ON public.recurring_tasks TO anon;

GRANT ALL ON public.recurring_tasks TO authenticated;

GRANT ALL ON public.recurring_tasks TO service_role;

CREATE INDEX recurring_tasks_next_due_idx ON public.recurring_tasks (active, next_due_date);

CREATE POLICY "Admins managers accountants manage recurring tasks" ON public.recurring_tasks
  TO authenticated
  USING ((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])))
  WITH CHECK ((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])));

CREATE POLICY "Authenticated users read recurring tasks" ON public.recurring_tasks
  FOR SELECT
  TO authenticated
  USING (true);

CREATE TABLE public.tasks (
  id                    uuid                     DEFAULT gen_random_uuid() NOT NULL,
  client_id             uuid,
  title                 text                     NOT NULL,
  description           text,
  assigned_to           uuid,
  priority              text                     DEFAULT 'Normal'::text NOT NULL,
  status                text                     DEFAULT 'Not Started'::text NOT NULL,
  task_type             text                     DEFAULT 'Computer'::text NOT NULL,
  due_date              date,
  estimated_hours       numeric(6,2)             DEFAULT 1,
  created_at            timestamp with time zone DEFAULT now() NOT NULL,
  completed_at          timestamp with time zone,
  recurring_template_id uuid,
  recurring_due_date    date
);

CREATE POLICY "Staff read own task activity" ON public.activity
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = activity.task_id) AND (tasks.assigned_to = public.current_employee_id())))));

ALTER TABLE public.tasks
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);

ALTER TABLE public.activity
  ADD CONSTRAINT activity_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE SET NULL;

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_recurring_template_id_fkey FOREIGN KEY (recurring_template_id) REFERENCES public.recurring_tasks(id) ON DELETE SET NULL;

GRANT ALL ON public.tasks TO anon;

GRANT ALL ON public.tasks TO authenticated;

GRANT ALL ON public.tasks TO service_role;

CREATE UNIQUE INDEX tasks_recurring_occurrence_uidx ON public.tasks (recurring_template_id, recurring_due_date)
  WHERE recurring_template_id IS NOT NULL;

CREATE INDEX tasks_due_date_idx ON public.tasks (due_date);

CREATE INDEX tasks_assigned_to_idx ON public.tasks (assigned_to);

CREATE INDEX tasks_client_id_idx ON public.tasks (client_id);

CREATE INDEX tasks_status_idx ON public.tasks (status);

CREATE POLICY "Admins managers accountants create tasks" ON public.tasks
  FOR INSERT
  TO authenticated
  WITH CHECK ((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])));

CREATE POLICY "Admins managers accountants delete tasks" ON public.tasks
  FOR DELETE
  TO authenticated
  USING ((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])));

CREATE POLICY "Admins managers accountants read all tasks" ON public.tasks
  FOR SELECT
  TO authenticated
  USING ((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])));

CREATE POLICY "Admins managers accountants update tasks" ON public.tasks
  FOR UPDATE
  TO authenticated
  USING ((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])))
  WITH CHECK ((public.current_employee_role() = ANY (ARRAY['Admin'::text, 'Manager'::text, 'Accountant'::text])));

CREATE POLICY "All authenticated users read tasks" ON public.tasks
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Staff read own tasks" ON public.tasks
  FOR SELECT
  TO authenticated
  USING ((assigned_to = public.current_employee_id()));

CREATE POLICY "Staff update own tasks" ON public.tasks
  FOR UPDATE
  TO authenticated
  USING ((assigned_to = public.current_employee_id()))
  WITH CHECK ((assigned_to = public.current_employee_id()));
