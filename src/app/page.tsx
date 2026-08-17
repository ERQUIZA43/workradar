"use client";

import { useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "../lib/supabase";

type Employee = {
  id: string;
  name: string;
  email: string | null;
  role: string;
  status: string;
  app_role: string;
  auth_user_id: string | null;
  created_at: string;
};

type Client = {
  id: string;
  name: string;
  contact_person: string | null;
  contact_number: string | null;
  email: string | null;
  status: string;
  created_at: string;
};

type Task = {
  id: string;
  client_id: string | null;
  assigned_to: string | null;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  task_type: string;
  due_date: string | null;
  estimated_hours: number | null;
  created_at: string;
  completed_at: string | null;
};

type Activity = {
  id: string;
  task_id: string | null;
  employee_id: string | null;
  action: string;
  created_at: string;
};

type Page =
  | "dashboard"
  | "tasks"
  | "clients"
  | "team"
  | "calendar"
  | "activity";

export default function Home() {
  const supabase = useMemo(() => createClient(), []);

  const [user, setUser] = useState<User | null>(null);
  const [currentEmployee, setCurrentEmployee] =
    useState<Employee | null>(null);

  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState("");

  const [page, setPage] = useState<Page>("dashboard");

  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);

  // LOGIN
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  // TASK
  const [showTaskModal, setShowTaskModal] = useState(false);

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskClient, setTaskClient] = useState("");
  const [taskEmployee, setTaskEmployee] = useState("");
  const [taskPriority, setTaskPriority] = useState("Normal");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskHours, setTaskHours] = useState("1");
  const [taskType, setTaskType] = useState("Computer");

  // EMPLOYEE
  const [showEmployeeModal, setShowEmployeeModal] = useState(false);

  const [editingEmployee, setEditingEmployee] =
    useState<Employee | null>(null);

  const [employeeName, setEmployeeName] = useState("");
  const [employeeEmail, setEmployeeEmail] = useState("");
  const [employeeRole, setEmployeeRole] = useState("Bookkeeper");

  // CLIENT
  const [showClientModal, setShowClientModal] = useState(false);

  const [editingClient, setEditingClient] =
    useState<Client | null>(null);

  const [clientName, setClientName] = useState("");
  const [clientContact, setClientContact] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");

  const [selectedClient, setSelectedClient] =
    useState<Client | null>(null);

  const [selectedEmployee, setSelectedEmployee] =
    useState<Employee | null>(null);

  const isManager = currentEmployee?.app_role === "Manager";

  useEffect(() => {
    initialize();
  }, []);

  async function initialize() {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const currentUser = session?.user ?? null;

      setUser(currentUser);

      if (currentUser) {
        await loadCurrentEmployee(currentUser.id);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  async function loadCurrentEmployee(authUserId: string) {
    setProfileError("");

    const { data, error } = await supabase
      .from("employees")
      .select("*")
      .eq("auth_user_id", authUserId)
      .maybeSingle();

    if (error) {
      console.error(error);
      setProfileError(error.message);
      return;
    }

    if (!data) {
      setProfileError(
        "Your login is not linked to an employee profile yet."
      );
      return;
    }

    setCurrentEmployee(data);

    await Promise.all([
      loadTasks(),
      loadEmployees(),
      loadClients(),
      loadActivity(),
    ]);
  }

  async function refreshEverything() {
    await Promise.all([
      loadTasks(),
      loadEmployees(),
      loadClients(),
      loadActivity(),
    ]);
  }

  async function loadTasks() {
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      return;
    }

    setTasks(data || []);
  }

  async function loadEmployees() {
    const { data, error } = await supabase
      .from("employees")
      .select("*")
      .order("name");

    if (error) {
      console.error(error);
      return;
    }

    setEmployees(data || []);
  }

  async function loadClients() {
    const { data, error } = await supabase
      .from("clients")
      .select("*")
      .order("name");

    if (error) {
      console.error(error);
      return;
    }

    setClients(data || []);
  }

  async function loadActivity() {
    const { data, error } = await supabase
      .from("activity")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error(error);
      return;
    }

    setActivities(data || []);
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();

    setLoginError("");

    const { data, error } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    if (error) {
      setLoginError(error.message);
      return;
    }

    setUser(data.user);

    if (data.user) {
      await loadCurrentEmployee(data.user.id);
    }
  }

  async function logout() {
    await supabase.auth.signOut();

    setUser(null);
    setCurrentEmployee(null);
    setTasks([]);
    setEmployees([]);
    setClients([]);
    setActivities([]);
    setPage("dashboard");
  }

  async function logActivity(
    taskId: string | null,
    action: string
  ) {
    if (!currentEmployee) return;

    await supabase.from("activity").insert({
      task_id: taskId,
      employee_id: currentEmployee.id,
      action,
    });
  }

  // ===============================
  // EMPLOYEE INVITATIONS
  // ===============================

  async function inviteEmployee(employee: Employee) {
    if (!isManager) return;

    if (!employee.email) {
      alert(
        "This employee does not have an email address. Edit the employee first."
      );
      return;
    }

    if (employee.auth_user_id) {
      alert(
        "This employee already has a linked WorkRadar login."
      );
      return;
    }

    const confirmed = window.confirm(
      `Send a WorkRadar invitation to ${employee.email}?`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(
        "/api/invite-employee",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            employeeId: employee.id,
            email: employee.email,
            name: employee.name,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        alert(
          result.error ||
            "The invitation could not be sent."
        );
        return;
      }

      alert(
        `Invitation successfully sent to ${employee.email}`
      );

      await refreshEverything();
    } catch (error) {
      console.error(error);

      alert(
        "Something went wrong while sending the invitation."
      );
    }
  }

  // ===============================
  // TASKS
  // ===============================

  function openTaskModal(clientId?: string) {
    if (!isManager) return;

    setTaskTitle("");
    setTaskDescription("");
    setTaskClient(clientId || "");
    setTaskEmployee("");
    setTaskPriority("Normal");
    setTaskDueDate("");
    setTaskHours("1");
    setTaskType("Computer");

    setShowTaskModal(true);
  }

  async function createTask(e: React.FormEvent) {
    e.preventDefault();

    if (!isManager) return;

    if (!taskTitle.trim()) {
      alert("Enter a task name.");
      return;
    }

    if (!taskClient) {
      alert("Select a client.");
      return;
    }

    if (!taskEmployee) {
      alert("Select an employee.");
      return;
    }

    const { data, error } = await supabase
      .from("tasks")
      .insert({
        title: taskTitle.trim(),
        description: taskDescription.trim() || null,
        client_id: taskClient,
        assigned_to: taskEmployee,
        priority: taskPriority,
        due_date: taskDueDate || null,
        estimated_hours: Number(taskHours) || 1,
        task_type: taskType,
        status: "Not Started",
      })
      .select()
      .single();

    if (error) {
      alert(error.message);
      return;
    }

    await logActivity(
      data.id,
      `Created task: ${taskTitle.trim()}`
    );

    setShowTaskModal(false);

    await refreshEverything();
  }

  async function startTask(task: Task) {
    const { error } = await supabase
      .from("tasks")
      .update({
        status: "In Progress",
      })
      .eq("id", task.id);

    if (error) {
      alert(error.message);
      return;
    }

    await logActivity(
      task.id,
      `Started task: ${task.title}`
    );

    await refreshEverything();
  }

  async function completeTask(task: Task) {
    const confirmed = window.confirm(
      `Mark "${task.title}" as completed?`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("tasks")
      .update({
        status: "Completed",
        completed_at: new Date().toISOString(),
      })
      .eq("id", task.id);

    if (error) {
      alert(error.message);
      return;
    }

    await logActivity(
      task.id,
      `Completed task: ${task.title}`
    );

    await refreshEverything();
  }

  async function reopenTask(task: Task) {
    if (!isManager) return;

    const { error } = await supabase
      .from("tasks")
      .update({
        status: "Not Started",
        completed_at: null,
      })
      .eq("id", task.id);

    if (error) {
      alert(error.message);
      return;
    }

    await logActivity(
      task.id,
      `Reopened task: ${task.title}`
    );

    await refreshEverything();
  }

  async function deleteTask(task: Task) {
    if (!isManager) return;

    const confirmed = window.confirm(
      `Permanently delete "${task.title}"?`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", task.id);

    if (error) {
      alert(error.message);
      return;
    }

    await refreshEverything();
  }

  // ===============================
  // EMPLOYEES
  // ===============================

  function openNewEmployee() {
    if (!isManager) return;

    setEditingEmployee(null);
    setEmployeeName("");
    setEmployeeEmail("");
    setEmployeeRole("Bookkeeper");

    setShowEmployeeModal(true);
  }

  function openEditEmployee(employee: Employee) {
    if (!isManager) return;

    setEditingEmployee(employee);
    setEmployeeName(employee.name);
    setEmployeeEmail(employee.email || "");
    setEmployeeRole(employee.role);

    setShowEmployeeModal(true);
  }

  async function saveEmployee(e: React.FormEvent) {
    e.preventDefault();

    if (!isManager) return;

    if (!employeeName.trim()) {
      alert("Employee name is required.");
      return;
    }

    if (editingEmployee) {
      const { error } = await supabase
        .from("employees")
        .update({
          name: employeeName.trim(),
          email: employeeEmail.trim() || null,
          role: employeeRole,
        })
        .eq("id", editingEmployee.id);

      if (error) {
        alert(error.message);
        return;
      }
    } else {
      const { error } = await supabase
        .from("employees")
        .insert({
          name: employeeName.trim(),
          email: employeeEmail.trim() || null,
          role: employeeRole,
          app_role: "Staff",
          status: "Active",
        });

      if (error) {
        alert(error.message);
        return;
      }
    }

    setShowEmployeeModal(false);

    await refreshEverything();
  }

  async function toggleEmployee(employee: Employee) {
    if (!isManager) return;

    if (employee.id === currentEmployee?.id) {
      alert("You cannot deactivate yourself.");
      return;
    }

    const newStatus =
      employee.status === "Active"
        ? "Inactive"
        : "Active";

    const confirmed = window.confirm(
      `${
        newStatus === "Inactive"
          ? "Deactivate"
          : "Reactivate"
      } ${employee.name}?`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("employees")
      .update({
        status: newStatus,
      })
      .eq("id", employee.id);

    if (error) {
      alert(error.message);
      return;
    }

    await refreshEverything();
  }

  // ===============================
  // CLIENTS
  // ===============================

  function openNewClient() {
    if (!isManager) return;

    setEditingClient(null);

    setClientName("");
    setClientContact("");
    setClientPhone("");
    setClientEmail("");

    setShowClientModal(true);
  }

  function openEditClient(client: Client) {
    if (!isManager) return;

    setEditingClient(client);

    setClientName(client.name);
    setClientContact(client.contact_person || "");
    setClientPhone(client.contact_number || "");
    setClientEmail(client.email || "");

    setShowClientModal(true);
  }

  async function saveClient(e: React.FormEvent) {
    e.preventDefault();

    if (!isManager) return;

    if (!clientName.trim()) {
      alert("Client name is required.");
      return;
    }

    if (editingClient) {
      const { error } = await supabase
        .from("clients")
        .update({
          name: clientName.trim(),
          contact_person:
            clientContact.trim() || null,
          contact_number:
            clientPhone.trim() || null,
          email: clientEmail.trim() || null,
        })
        .eq("id", editingClient.id);

      if (error) {
        alert(error.message);
        return;
      }
    } else {
      const { error } = await supabase
        .from("clients")
        .insert({
          name: clientName.trim(),
          contact_person:
            clientContact.trim() || null,
          contact_number:
            clientPhone.trim() || null,
          email: clientEmail.trim() || null,
          status: "Active",
        });

      if (error) {
        alert(error.message);
        return;
      }
    }

    setShowClientModal(false);

    await refreshEverything();
  }

  async function toggleClient(client: Client) {
    if (!isManager) return;

    const newStatus =
      client.status === "Active"
        ? "Inactive"
        : "Active";

    const { error } = await supabase
      .from("clients")
      .update({
        status: newStatus,
      })
      .eq("id", client.id);

    if (error) {
      alert(error.message);
      return;
    }

    await refreshEverything();
  }

  // ===============================
  // HELPERS
  // ===============================

  const today = new Date()
    .toISOString()
    .slice(0, 10);

  const activeTasks = tasks.filter(
    (task) => task.status !== "Completed"
  );

  const completedTasks = tasks.filter(
    (task) => task.status === "Completed"
  );

  const overdueTasks = activeTasks.filter(
    (task) =>
      task.due_date &&
      task.due_date < today
  );

  const dueToday = activeTasks.filter(
    (task) =>
      task.due_date === today
  );

  const activeEmployees = employees.filter(
    (employee) =>
      employee.status === "Active"
  );

  const activeClients = clients.filter(
    (client) =>
      client.status === "Active"
  );

  function getClientName(id: string | null) {
    if (!id) return "No Client";

    return (
      clients.find(
        (client) =>
          client.id === id
      )?.name || "Client"
    );
  }

  function getEmployeeName(id: string | null) {
    if (!id) return "Unassigned";

    return (
      employees.find(
        (employee) =>
          employee.id === id
      )?.name || "Former Employee"
    );
  }

  function getActivityEmployee(
    id: string | null
  ) {
    if (!id) return "System";

    return (
      employees.find(
        (employee) =>
          employee.id === id
      )?.name || "Employee"
    );
  }

  function statusBadge(task: Task) {
    if (task.status === "Completed") {
      return {
        label: "COMPLETED",
        css: "bg-green-100 text-green-700",
      };
    }

    if (
      task.due_date &&
      task.due_date < today
    ) {
      return {
        label: "OVERDUE",
        css: "bg-red-100 text-red-700",
      };
    }

    if (
      task.due_date === today
    ) {
      return {
        label: "DUE TODAY",
        css: "bg-orange-100 text-orange-700",
      };
    }

    if (
      task.status === "In Progress"
    ) {
      return {
        label: "IN PROGRESS",
        css: "bg-blue-100 text-blue-700",
      };
    }

    return {
      label: "NOT STARTED",
      css: "bg-slate-100 text-slate-600",
    };
  }

  // ===============================
  // LOADING
  // ===============================

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <h1 className="text-2xl font-bold">
          Work
          <span className="text-blue-600">
            Radar
          </span>
        </h1>
      </main>
    );
  }

  // ===============================
  // LOGIN
  // ===============================

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
          <h1 className="text-center text-3xl font-bold">
            Work
            <span className="text-blue-600">
              Radar
            </span>
          </h1>

          <p className="mb-8 mt-2 text-center text-sm text-slate-500">
            Accounting Work Management
          </p>

          <form
            onSubmit={login}
            className="space-y-4"
          >
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) =>
                setEmail(e.target.value)
              }
              className="input"
              required
            />

            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) =>
                setPassword(e.target.value)
              }
              className="input"
              required
            />

            {loginError && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {loginError}
              </div>
            )}

            <button className="w-full rounded-lg bg-blue-600 py-3 font-bold text-white">
              Sign In
            </button>
          </form>
        </div>

        <GlobalStyles />
      </main>
    );
  }

  if (!currentEmployee) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-5">
        <div className="max-w-lg rounded-2xl bg-white p-8 shadow">
          <h1 className="text-2xl font-bold">
            Account not linked
          </h1>

          <p className="mt-3">
            Your login exists but has not
            been linked to an employee
            profile.
          </p>

          {profileError && (
            <p className="mt-3 text-red-600">
              {profileError}
            </p>
          )}

          <button
            onClick={logout}
            className="mt-6 rounded-lg bg-slate-900 px-5 py-3 font-bold text-white"
          >
            Sign Out
          </button>
        </div>
      </main>
    );
  }

  function TaskCard({
    task,
  }: {
    task: Task;
  }) {
    const badge = statusBadge(task);

    return (
      <div className="rounded-xl border bg-white p-4 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold">
                {task.title}
              </h3>

              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${badge.css}`}
              >
                {badge.label}
              </span>
            </div>

            <p className="mt-1 font-semibold text-blue-700">
              {getClientName(
                task.client_id
              )}
            </p>

            {task.description && (
              <p className="mt-2 text-sm text-slate-600">
                {task.description}
              </p>
            )}

            <p className="mt-3 text-xs text-slate-400">
              {isManager && (
                <>
                  Assigned to{" "}
                  <strong>
                    {getEmployeeName(
                      task.assigned_to
                    )}
                  </strong>{" "}
                  •{" "}
                </>
              )}

              Due{" "}
              {task.due_date ||
                "No deadline"}{" "}
              • {task.priority} •{" "}
              {task.estimated_hours || 1}h
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {task.status ===
              "Not Started" && (
              <button
                onClick={() =>
                  startTask(task)
                }
                className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700"
              >
                Start Task
              </button>
            )}

            {task.status !==
              "Completed" && (
              <button
                onClick={() =>
                  completeTask(task)
                }
                className="rounded-lg bg-green-50 px-3 py-2 text-xs font-bold text-green-700"
              >
                ✓ Complete
              </button>
            )}

            {isManager &&
              task.status ===
                "Completed" && (
                <button
                  onClick={() =>
                    reopenTask(task)
                  }
                  className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold"
                >
                  Reopen
                </button>
              )}

            {isManager && (
              <button
                onClick={() =>
                  deleteTask(task)
                }
                className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700"
              >
                Delete
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  function Dashboard() {
    return (
      <>
        <PageHeader
          title={
            isManager
              ? "Dashboard"
              : `Hello, ${currentEmployee.name}`
          }
          subtitle={
            isManager
              ? "See what needs attention across the firm."
              : "Here is your assigned work."
          }
          button={
            isManager
              ? "+ Create Task"
              : undefined
          }
          onClick={
            isManager
              ? () => openTaskModal()
              : undefined
          }
        />

        <div className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            title="Overdue"
            value={overdueTasks.length}
            color="text-red-600"
          />

          <StatCard
            title="Due Today"
            value={dueToday.length}
            color="text-orange-500"
          />

          <StatCard
            title="Active"
            value={activeTasks.length}
          />

          <StatCard
            title="Completed"
            value={completedTasks.length}
            color="text-green-600"
          />
        </div>

        <div className="space-y-3">
          {activeTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
            />
          ))}

          {activeTasks.length === 0 && (
            <EmptyState
              text={
                isManager
                  ? "No active work."
                  : "You have no active tasks."
              }
            />
          )}
        </div>
      </>
    );
  }

  function TasksPage() {
    return (
      <>
        <PageHeader
          title={
            isManager
              ? "Tasks"
              : "My Work"
          }
          subtitle={
            isManager
              ? "All work across the firm."
              : "Tasks assigned to you."
          }
          button={
            isManager
              ? "+ Create Task"
              : undefined
          }
          onClick={
            isManager
              ? () => openTaskModal()
              : undefined
          }
        />

        <div className="space-y-3">
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
            />
          ))}
        </div>
      </>
    );
  }

  function ClientsPage() {
    if (selectedClient) {
      const clientTasks =
        tasks.filter(
          (task) =>
            task.client_id ===
            selectedClient.id
        );

      return (
        <>
          <button
            onClick={() =>
              setSelectedClient(null)
            }
            className="mb-5 text-sm font-bold text-blue-600"
          >
            ← Back to Clients
          </button>

          <h1 className="text-3xl font-bold">
            {selectedClient.name}
          </h1>

          <p className="mt-2 text-slate-500">
            {selectedClient.contact_person ||
              "No contact person"}
          </p>

          <div className="mt-8 space-y-3">
            {clientTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
              />
            ))}
          </div>
        </>
      );
    }

    return (
      <>
        <PageHeader
          title="Clients"
          subtitle="Accounting clients and their work."
          button={
            isManager
              ? "+ Add Client"
              : undefined
          }
          onClick={
            isManager
              ? openNewClient
              : undefined
          }
        />

        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {clients.map((client) => (
            <div
              key={client.id}
              className="rounded-xl border bg-white p-5 shadow-sm"
            >
              <h3 className="text-lg font-bold">
                {client.name}
              </h3>

              <p className="text-xs text-slate-400">
                {client.status}
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    setSelectedClient(
                      client
                    )
                  }
                  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white"
                >
                  Open
                </button>

                {isManager && (
                  <>
                    <button
                      onClick={() =>
                        openEditClient(
                          client
                        )
                      }
                      className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() =>
                        toggleClient(
                          client
                        )
                      }
                      className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold"
                    >
                      {client.status ===
                      "Active"
                        ? "Deactivate"
                        : "Reactivate"}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </>
    );
  }

  function TeamPage() {
    if (!isManager) {
      return (
        <EmptyState text="Manager access required." />
      );
    }

    if (selectedEmployee) {
      const employeeTasks =
        tasks.filter(
          (task) =>
            task.assigned_to ===
            selectedEmployee.id
        );

      return (
        <>
          <button
            onClick={() =>
              setSelectedEmployee(null)
            }
            className="mb-5 text-sm font-bold text-blue-600"
          >
            ← Back to Team
          </button>

          <h1 className="text-3xl font-bold">
            {selectedEmployee.name}
          </h1>

          <p className="text-slate-500">
            {selectedEmployee.role}
          </p>

          <div className="mt-8 space-y-3">
            {employeeTasks.map(
              (task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                />
              )
            )}
          </div>
        </>
      );
    }

    return (
      <>
        <PageHeader
          title="Team"
          subtitle="Manage employees and their WorkRadar access."
          button="+ Add Employee"
          onClick={openNewEmployee}
        />

        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {employees.map(
            (employee) => {
              const employeeTasks =
                activeTasks.filter(
                  (task) =>
                    task.assigned_to ===
                    employee.id
                );

              const hours =
                employeeTasks.reduce(
                  (total, task) =>
                    total +
                    Number(
                      task.estimated_hours ||
                        0
                    ),
                  0
                );

              return (
                <div
                  key={employee.id}
                  className="rounded-xl border bg-white p-5 shadow-sm"
                >
                  <h3 className="text-lg font-bold">
                    {employee.name}
                  </h3>

                  <p className="text-sm text-slate-500">
                    {employee.role}
                  </p>

                  <p className="text-xs text-slate-400">
                    {employee.status} •{" "}
                    {employee.app_role}
                  </p>

                  <p className="mt-4 text-sm">
                    {employeeTasks.length}{" "}
                    active tasks • {hours}h
                  </p>

                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      onClick={() =>
                        setSelectedEmployee(
                          employee
                        )
                      }
                      className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white"
                    >
                      View Work
                    </button>

                    <button
                      onClick={() =>
                        openEditEmployee(
                          employee
                        )
                      }
                      className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold"
                    >
                      Edit
                    </button>

                    {!employee.auth_user_id &&
                      employee.email && (
                        <button
                          onClick={() =>
                            inviteEmployee(
                              employee
                            )
                          }
                          className="rounded-lg bg-purple-50 px-3 py-2 text-xs font-bold text-purple-700 hover:bg-purple-100"
                        >
                          Invite Login
                        </button>
                      )}

                    {employee.auth_user_id && (
                      <span className="rounded-lg bg-green-50 px-3 py-2 text-xs font-bold text-green-700">
                        ✓ Login Linked
                      </span>
                    )}

                    <button
                      onClick={() =>
                        toggleEmployee(
                          employee
                        )
                      }
                      className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold"
                    >
                      {employee.status ===
                      "Active"
                        ? "Deactivate"
                        : "Reactivate"}
                    </button>
                  </div>
                </div>
              );
            }
          )}
        </div>
      </>
    );
  }

  function CalendarPage() {
    const datedTasks = [
      ...tasks,
    ]
      .filter(
        (task) =>
          task.due_date
      )
      .sort((a, b) =>
        (a.due_date || "").localeCompare(
          b.due_date || ""
        )
      );

    return (
      <>
        <PageHeader
          title="Calendar"
          subtitle="Upcoming deadlines."
        />

        <div className="space-y-3">
          {datedTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
            />
          ))}
        </div>
      </>
    );
  }

  function ActivityPage() {
    return (
      <>
        <PageHeader
          title="Activity"
          subtitle="Recent WorkRadar activity."
        />

        <div className="rounded-xl border bg-white shadow-sm">
          {activities.map(
            (activity) => (
              <div
                key={activity.id}
                className="border-b p-4 last:border-none"
              >
                <p className="font-medium">
                  {activity.action}
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  {getActivityEmployee(
                    activity.employee_id
                  )}{" "}
                  •{" "}
                  {new Date(
                    activity.created_at
                  ).toLocaleString()}
                </p>
              </div>
            )
          )}

          {activities.length ===
            0 && (
            <div className="p-10 text-center text-slate-400">
              No activity yet.
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 bg-slate-950 p-5 text-white md:block">
          <div className="mb-2 text-2xl font-bold">
            Work
            <span className="text-blue-400">
              Radar
            </span>
          </div>

          <p className="font-semibold">
            {currentEmployee.name}
          </p>

          <p className="mb-8 text-xs text-slate-500">
            {currentEmployee.role} •{" "}
            {currentEmployee.app_role}
          </p>

          <Navigation
            page={page}
            isManager={
              !!isManager
            }
            setPage={(next) => {
              setSelectedClient(null);
              setSelectedEmployee(null);
              setPage(next);
            }}
          />

          <button
            onClick={logout}
            className="mt-10 text-sm text-slate-400"
          >
            Sign Out
          </button>
        </aside>

        <section className="min-w-0 flex-1 p-4 pb-24 pt-6 md:p-8">
          {page ===
            "dashboard" && (
            <Dashboard />
          )}

          {page === "tasks" && (
            <TasksPage />
          )}

          {page ===
            "clients" && (
            <ClientsPage />
          )}

          {page === "team" &&
            isManager && (
              <TeamPage />
            )}

          {page ===
            "calendar" && (
            <CalendarPage />
          )}

          {page ===
            "activity" && (
            <ActivityPage />
          )}
        </section>
      </div>

      {showTaskModal &&
        isManager && (
          <Modal
            title="Create Task"
            close={() =>
              setShowTaskModal(
                false
              )
            }
          >
            <form
              onSubmit={
                createTask
              }
              className="space-y-4"
            >
              <FormField label="Client">
                <select
                  value={
                    taskClient
                  }
                  onChange={(e) =>
                    setTaskClient(
                      e.target
                        .value
                    )
                  }
                  className="input"
                  required
                >
                  <option value="">
                    Select client
                  </option>

                  {activeClients.map(
                    (client) => (
                      <option
                        key={
                          client.id
                        }
                        value={
                          client.id
                        }
                      >
                        {
                          client.name
                        }
                      </option>
                    )
                  )}
                </select>
              </FormField>

              <FormField label="Assign To">
                <select
                  value={
                    taskEmployee
                  }
                  onChange={(e) =>
                    setTaskEmployee(
                      e.target
                        .value
                    )
                  }
                  className="input"
                  required
                >
                  <option value="">
                    Select employee
                  </option>

                  {activeEmployees.map(
                    (employee) => (
                      <option
                        key={
                          employee.id
                        }
                        value={
                          employee.id
                        }
                      >
                        {
                          employee.name
                        }
                      </option>
                    )
                  )}
                </select>
              </FormField>

              <FormField label="Task">
                <input
                  value={
                    taskTitle
                  }
                  onChange={(e) =>
                    setTaskTitle(
                      e.target
                        .value
                    )
                  }
                  className="input"
                  required
                />
              </FormField>

              <FormField label="Description">
                <textarea
                  value={
                    taskDescription
                  }
                  onChange={(e) =>
                    setTaskDescription(
                      e.target
                        .value
                    )
                  }
                  className="input"
                />
              </FormField>

              <FormField label="Priority">
                <select
                  value={
                    taskPriority
                  }
                  onChange={(e) =>
                    setTaskPriority(
                      e.target
                        .value
                    )
                  }
                  className="input"
                >
                  <option>
                    Normal
                  </option>
                  <option>
                    High
                  </option>
                  <option>
                    Urgent
                  </option>
                </select>
              </FormField>

              <FormField label="Due Date">
                <input
                  type="date"
                  value={
                    taskDueDate
                  }
                  onChange={(e) =>
                    setTaskDueDate(
                      e.target
                        .value
                    )
                  }
                  className="input"
                />
              </FormField>

              <FormField label="Estimated Hours">
                <input
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={
                    taskHours
                  }
                  onChange={(e) =>
                    setTaskHours(
                      e.target
                        .value
                    )
                  }
                  className="input"
                />
              </FormField>

              <FormField label="Task Type">
                <select
                  value={
                    taskType
                  }
                  onChange={(e) =>
                    setTaskType(
                      e.target
                        .value
                    )
                  }
                  className="input"
                >
                  <option>
                    Computer
                  </option>

                  <option>
                    Field / Client
                    Visit
                  </option>
                </select>
              </FormField>

              <ModalButtons
                cancel={() =>
                  setShowTaskModal(
                    false
                  )
                }
                submit="Create Task"
              />
            </form>
          </Modal>
        )}

      {showEmployeeModal &&
        isManager && (
          <Modal
            title={
              editingEmployee
                ? "Edit Employee"
                : "Add Employee"
            }
            close={() =>
              setShowEmployeeModal(
                false
              )
            }
          >
            <form
              onSubmit={
                saveEmployee
              }
              className="space-y-4"
            >
              <FormField label="Name">
                <input
                  value={
                    employeeName
                  }
                  onChange={(e) =>
                    setEmployeeName(
                      e.target
                        .value
                    )
                  }
                  className="input"
                  required
                />
              </FormField>

              <FormField label="Email">
                <input
                  type="email"
                  value={
                    employeeEmail
                  }
                  onChange={(e) =>
                    setEmployeeEmail(
                      e.target
                        .value
                    )
                  }
                  className="input"
                />
              </FormField>

              <FormField label="Role">
                <select
                  value={
                    employeeRole
                  }
                  onChange={(e) =>
                    setEmployeeRole(
                      e.target
                        .value
                    )
                  }
                  className="input"
                >
                  <option>
                    Bookkeeper
                  </option>

                  <option>
                    Accountant
                  </option>

                  <option>
                    Field Staff
                  </option>

                  <option>
                    Admin
                  </option>

                  <option>
                    Other
                  </option>
                </select>
              </FormField>

              <ModalButtons
                cancel={() =>
                  setShowEmployeeModal(
                    false
                  )
                }
                submit={
                  editingEmployee
                    ? "Save Changes"
                    : "Add Employee"
                }
              />
            </form>
          </Modal>
        )}

      {showClientModal &&
        isManager && (
          <Modal
            title={
              editingClient
                ? "Edit Client"
                : "Add Client"
            }
            close={() =>
              setShowClientModal(
                false
              )
            }
          >
            <form
              onSubmit={
                saveClient
              }
              className="space-y-4"
            >
              <FormField label="Client Name">
                <input
                  value={
                    clientName
                  }
                  onChange={(e) =>
                    setClientName(
                      e.target
                        .value
                    )
                  }
                  className="input"
                  required
                />
              </FormField>

              <FormField label="Contact Person">
                <input
                  value={
                    clientContact
                  }
                  onChange={(e) =>
                    setClientContact(
                      e.target
                        .value
                    )
                  }
                  className="input"
                />
              </FormField>

              <FormField label="Contact Number">
                <input
                  value={
                    clientPhone
                  }
                  onChange={(e) =>
                    setClientPhone(
                      e.target
                        .value
                    )
                  }
                  className="input"
                />
              </FormField>

              <FormField label="Email">
                <input
                  type="email"
                  value={
                    clientEmail
                  }
                  onChange={(e) =>
                    setClientEmail(
                      e.target
                        .value
                    )
                  }
                  className="input"
                />
              </FormField>

              <ModalButtons
                cancel={() =>
                  setShowClientModal(
                    false
                  )
                }
                submit={
                  editingClient
                    ? "Save Changes"
                    : "Add Client"
                }
              />
            </form>
          </Modal>
        )}

      <GlobalStyles />
    </main>
  );
}

// =================================
// SMALL COMPONENTS
// =================================

function PageHeader({
  title,
  subtitle,
  button,
  onClick,
}: {
  title: string;
  subtitle: string;
  button?: string;
  onClick?: () => void;
}) {
  return (
    <header className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <div>
        <h1 className="text-3xl font-bold">
          {title}
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          {subtitle}
        </p>
      </div>

      {button && onClick && (
        <button
          onClick={onClick}
          className="rounded-lg bg-blue-600 px-5 py-3 font-bold text-white"
        >
          {button}
        </button>
      )}
    </header>
  );
}

function StatCard({
  title,
  value,
  color = "text-slate-900",
}: {
  title: string;
  value: number;
  color?: string;
}) {
  return (
    <div className="rounded-xl border bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">
        {title}
      </p>

      <p
        className={`mt-2 text-3xl font-bold ${color}`}
      >
        {value}
      </p>
    </div>
  );
}

function EmptyState({
  text,
}: {
  text: string;
}) {
  return (
    <div className="rounded-xl border border-dashed bg-white p-10 text-center text-sm text-slate-400">
      {text}
    </div>
  );
}

function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6">
        <div className="mb-5 flex justify-between">
          <h2 className="text-xl font-bold">
            {title}
          </h2>

          <button
            onClick={close}
            className="text-2xl"
          >
            ×
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}

function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-bold">
        {label}
      </label>

      {children}
    </div>
  );
}

function ModalButtons({
  cancel,
  submit,
}: {
  cancel: () => void;
  submit: string;
}) {
  return (
    <div className="flex justify-end gap-3 pt-3">
      <button
        type="button"
        onClick={cancel}
        className="rounded-lg bg-slate-100 px-5 py-3 font-bold"
      >
        Cancel
      </button>

      <button
        type="submit"
        className="rounded-lg bg-blue-600 px-5 py-3 font-bold text-white"
      >
        {submit}
      </button>
    </div>
  );
}

function Navigation({
  page,
  isManager,
  setPage,
}: {
  page: Page;
  isManager: boolean;
  setPage: (page: Page) => void;
}) {
  const items = [
    {
      id: "dashboard" as Page,
      label: "🏠 Dashboard",
    },

    {
      id: "tasks" as Page,
      label: isManager
        ? "✓ Tasks"
        : "✓ My Work",
    },

    {
      id: "clients" as Page,
      label: "👥 Clients",
    },

    ...(isManager
      ? [
          {
            id: "team" as Page,
            label: "👤 Team",
          },
        ]
      : []),

    {
      id: "calendar" as Page,
      label: "📅 Calendar",
    },

    {
      id: "activity" as Page,
      label: "↻ Activity",
    },
  ];

  return (
    <nav className="space-y-2">
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() =>
            setPage(item.id)
          }
          className={`w-full rounded-lg px-4 py-3 text-left text-sm ${
            page === item.id
              ? "bg-slate-800 text-white"
              : "text-slate-400"
          }`}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}

function GlobalStyles() {
  return (
    <style jsx global>{`
      .input {
        width: 100%;
        border: 1px solid #d7dde6;
        border-radius: 0.6rem;
        padding: 0.75rem;
        outline: none;
        background: white;
      }

      .input:focus {
        border-color: #2563eb;
      }

      button {
        cursor: pointer;
      }
    `}</style>
  );
}