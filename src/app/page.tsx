"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "../lib/supabase";

type Employee = {
  id: string;
  name: string;
  email: string | null;
  role: string;
  status: string;
  auth_user_id: string | null;
  app_role: string;
  account_setup_complete: boolean;
  created_at: string;
};

type Client = {
  id: string;
  name: string;
  contact_person: string | null;
  contact_number: string | null;
  email: string | null;
  notes: string | null;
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
  recurring_template_id: string | null;
  recurring_due_date: string | null;
  created_at: string;
  completed_at: string | null;
};

type RecurringTask = {
  id: string;
  client_id: string;
  assigned_to: string | null;
  title: string;
  description: string | null;
  priority: string;
  task_type: string;
  estimated_hours: number;
  recurrence: "Weekly" | "Monthly" | "Quarterly" | "Yearly";
  next_due_date: string;
  generate_days_before: number;
  active: boolean;
  created_at: string;
  updated_at: string;
};

type TaskFilter =
  | "All"
  | "Unassigned"
  | "Overdue"
  | "Due Today"
  | "Due This Week"
  | "Not Started"
  | "In Progress"
  | "Completed";

type Page =
  | "dashboard"
  | "tasks"
  | "mytasks"
  | "clients"
  | "team"
  | "calendar"
  | "activity";

export default function Home() {
  const supabase = createClient();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState<Page>("dashboard");

  const [tasks, setTasks] = useState<Task[]>([]);
  const [recurringTasks, setRecurringTasks] =
    useState<RecurringTask[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [currentEmployee, setCurrentEmployee] =
    useState<Employee | null>(null);
  const [clientSearch, setClientSearch] = useState("");
  const [taskSearch, setTaskSearch] = useState("");
  const [myTaskSearch, setMyTaskSearch] = useState("");
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("All");
  const [myTaskFilter, setMyTaskFilter] =
    useState<TaskFilter>("All");

  // Login
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  // Task modal
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskClient, setTaskClient] = useState("");
  const [taskEmployee, setTaskEmployee] = useState("");
  const [taskPriority, setTaskPriority] = useState("Normal");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskHours, setTaskHours] = useState("1");
  const [taskType, setTaskType] = useState("Computer");
  const [taskRecurrence, setTaskRecurrence] = useState("None");
  const [taskGenerateDays, setTaskGenerateDays] = useState("14");

  // Employee modal
  const [showEmployeeModal, setShowEmployeeModal] = useState(false);
  const [editingEmployee, setEditingEmployee] =
    useState<Employee | null>(null);

  const [employeeName, setEmployeeName] = useState("");
  const [employeeEmail, setEmployeeEmail] = useState("");
  const [employeeRole, setEmployeeRole] = useState("Bookkeeper");

  // Client modal
  const [showClientModal, setShowClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  const [clientName, setClientName] = useState("");
  const [clientContact, setClientContact] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientNotes, setClientNotes] = useState("");

  // Client detail
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);

  // Employee detail
  const [selectedEmployee, setSelectedEmployee] =
    useState<Employee | null>(null);

  useEffect(() => {
    checkUser();

    // Supabase access-token JWTs can remain valid for a short time even after
    // an Auth user is deleted. Check the employee/account record regularly so
    // a deleted or deactivated employee is removed from WorkRadar quickly.
    const accountCheck = window.setInterval(() => {
      verifyAccountStillActive();
    }, 10000);

    function checkWhenVisible() {
      if (document.visibilityState === "visible") {
        verifyAccountStillActive();
      }
    }

    window.addEventListener("focus", verifyAccountStillActive);
    document.addEventListener("visibilitychange", checkWhenVisible);

    return () => {
      window.clearInterval(accountCheck);
      window.removeEventListener("focus", verifyAccountStillActive);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, []);

  async function forceLocalLogout(message?: string) {
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch (error) {
      console.error("Automatic sign-out error:", error);
    }

    setUser(null);
    setCurrentEmployee(null);
    setTasks([]);
    setRecurringTasks([]);
    setEmployees([]);
    setClients([]);
    setSelectedClient(null);
    setSelectedEmployee(null);
    setPage("dashboard");

    if (message) {
      alert(message);
    }
  }

  async function verifyAccountStillActive() {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) return;

    // getUser performs a network validation against Supabase Auth.
    const {
      data: { user: validatedUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !validatedUser) {
      await forceLocalLogout(
        "Your WorkRadar account is no longer active. You have been signed out."
      );
      return;
    }

    const { data: employee, error: employeeError } = await supabase
      .from("employees")
      .select("id, status")
      .eq("auth_user_id", validatedUser.id)
      .maybeSingle();

    // A deleted employee has no employee row. An inactive employee should also
    // lose access automatically.
    if (!employeeError && (!employee || employee.status !== "Active")) {
      await forceLocalLogout(
        "Your WorkRadar account has been removed or deactivated. You have been signed out."
      );
    }
  }

  async function checkUser() {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const currentUser = session?.user ?? null;

      setUser(currentUser);

      if (currentUser) {
        await loadEverything(currentUser.id);
      } else {
        setCurrentEmployee(null);
      }
    } catch (error) {
      console.error("Authentication error:", error);
    } finally {
      setLoading(false);
    }
  }

  async function loadEverything(userId: string) {
    await Promise.all([
      loadCurrentEmployee(userId),
      loadTasks(),
      loadRecurringTasks(),
      loadEmployees(),
      loadClients(),
    ]);
  }

  async function loadCurrentEmployee(userId: string) {
    const { data, error } = await supabase
      .from("employees")
      .select("*")
      .eq("auth_user_id", userId)
      .maybeSingle();

    if (error) {
      console.error("Current employee error:", error);
      setCurrentEmployee(null);
      return;
    }

    setCurrentEmployee(data || null);
  }

  async function loadTasks() {
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Tasks error:", error);
      return;
    }

    setTasks(data || []);
  }

  async function loadRecurringTasks() {
    const { data, error } = await supabase
      .from("recurring_tasks")
      .select("*")
      .order("next_due_date", { ascending: true });

    if (error) {
      console.error("Recurring tasks error:", error);
      return;
    }

    setRecurringTasks(data || []);
  }

  async function loadEmployees() {
    const { data, error } = await supabase
      .from("employees")
      .select("*")
      .order("name");

    if (error) {
      console.error("Employees error:", error);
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
      console.error("Clients error:", error);
      return;
    }

    setClients(data || []);
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();

    setLoginError("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setLoginError(error.message);
      return;
    }

    await checkUser();
  }

  async function logout() {
    await forceLocalLogout();
  }

  // -----------------------------
  // TASKS
  // -----------------------------

  function openTaskModal() {
    setTaskTitle("");
    setTaskDescription("");
    setTaskClient("");
    setTaskEmployee("");
    setTaskPriority("Normal");
    setTaskDueDate("");
    setTaskHours("1");
    setTaskType("Computer");
    setTaskRecurrence("None");
    setTaskGenerateDays("14");

    setShowTaskModal(true);
  }

  function nextRecurringDate(
    dateString: string,
    recurrence: string
  ) {
    const [year, month, day] = dateString
      .split("-")
      .map(Number);

    if (recurrence === "Weekly") {
      const date = new Date(year, month - 1, day + 7);
      return localDateKey(date);
    }

    const monthsToAdd =
      recurrence === "Monthly"
        ? 1
        : recurrence === "Quarterly"
        ? 3
        : 12;

    const targetMonthIndex =
      month - 1 + monthsToAdd;

    const targetYear =
      year + Math.floor(targetMonthIndex / 12);

    const targetMonth =
      ((targetMonthIndex % 12) + 12) % 12;

    const lastDay = new Date(
      targetYear,
      targetMonth + 1,
      0
    ).getDate();

    const safeDay = Math.min(day, lastDay);

    return localDateKey(
      new Date(targetYear, targetMonth, safeDay)
    );
  }

  async function createTask(e: React.FormEvent) {
    e.preventDefault();

    if (!taskTitle.trim()) {
      alert("Please enter a task.");
      return;
    }

    if (!taskClient) {
      alert("Please choose a client.");
      return;
    }

    if (taskRecurrence !== "None" && !taskDueDate) {
      alert("A recurring task needs a due date.");
      return;
    }

    const { data, error } = await supabase
      .from("tasks")
      .insert({
        title: taskTitle.trim(),
        description: taskDescription.trim() || null,
        client_id: taskClient,
        assigned_to: taskEmployee || null,
        priority: taskPriority,
        due_date: taskDueDate || null,
        estimated_hours: Number(taskHours) || 1,
        task_type: taskType,
        status: "Not Started",
      })
      .select()
      .single();

    if (error) {
      alert("Could not create task: " + error.message);
      return;
    }

    if (data) {
      await supabase.from("activity").insert({
        task_id: data.id,
        action: `Task created: ${taskTitle.trim()}`,
      });
    }

    if (taskRecurrence !== "None" && taskDueDate) {
      const nextDueDate = nextRecurringDate(
        taskDueDate,
        taskRecurrence
      );

      const { error: recurringError } = await supabase
        .from("recurring_tasks")
        .insert({
          client_id: taskClient,
          assigned_to: taskEmployee || null,
          title: taskTitle.trim(),
          description: taskDescription.trim() || null,
          priority: taskPriority,
          task_type: taskType,
          estimated_hours: Number(taskHours) || 1,
          recurrence: taskRecurrence,
          next_due_date: nextDueDate,
          generate_days_before:
            Math.max(
              0,
              Math.min(
                90,
                Number(taskGenerateDays) || 14
              )
            ),
          active: true,
          created_by: currentEmployee?.id || null,
        });

      if (recurringError) {
        alert(
          "The first task was created, but the recurring schedule could not be saved: " +
            recurringError.message
        );
      } else {
        await supabase.from("activity").insert({
          task_id: data?.id || null,
          action:
            `Recurring schedule created: ${taskRecurrence} ` +
            `for ${taskTitle.trim()}`,
        });
      }
    }

    setShowTaskModal(false);

    await Promise.all([
      loadTasks(),
      loadRecurringTasks(),
    ]);
  }

  async function toggleRecurringSchedule(
    schedule: RecurringTask
  ) {
    const { error } = await supabase
      .from("recurring_tasks")
      .update({ active: !schedule.active })
      .eq("id", schedule.id);

    if (error) {
      alert(
        "Could not update recurring schedule: " +
          error.message
      );
      return;
    }

    await loadRecurringTasks();
  }

  async function deleteRecurringSchedule(
    schedule: RecurringTask
  ) {
    const yes = window.confirm(
      `Delete the recurring schedule "${schedule.title}"?\n\nExisting tasks will stay in WorkRadar. Only future automatic task creation will stop.`
    );

    if (!yes) return;

    const { error } = await supabase
      .from("recurring_tasks")
      .delete()
      .eq("id", schedule.id);

    if (error) {
      alert(
        "Could not delete recurring schedule: " +
          error.message
      );
      return;
    }

    await loadRecurringTasks();
  }

  async function startTask(id: string) {
    const { error } = await supabase
      .from("tasks")
      .update({
        status: "In Progress",
      })
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    await supabase.from("activity").insert({
      task_id: id,
      action: "Task marked In Progress",
    });

    await loadTasks();
  }

  async function completeTask(id: string) {
    const { error } = await supabase
      .from("tasks")
      .update({
        status: "Completed",
        completed_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    await supabase.from("activity").insert({
      task_id: id,
      action: "Task completed",
    });

    await loadTasks();
  }

  async function deleteTask(id: string) {
    const yes = window.confirm(
      "Delete this task permanently? Completed tasks are usually better kept for history."
    );

    if (!yes) return;

    const { error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadTasks();
  }

  // -----------------------------
  // EMPLOYEES
  // -----------------------------

  function openNewEmployee() {
    setEditingEmployee(null);
    setEmployeeName("");
    setEmployeeEmail("");
    setEmployeeRole("Bookkeeper");
    setShowEmployeeModal(true);
  }

  function openEditEmployee(employee: Employee) {
    if (!canManageEmployee(employee)) {
      alert("You can only manage employees below your role level.");
      return;
    }

    setEditingEmployee(employee);
    setEmployeeName(employee.name);
    setEmployeeEmail(employee.email || "");
    setEmployeeRole(employee.role);
    setShowEmployeeModal(true);
  }

  async function saveEmployee(e: React.FormEvent) {
    e.preventDefault();

    if (!employeeName.trim()) {
      alert("Employee name is required.");
      return;
    }

    if (!canAssignRole(employeeRole)) {
      alert("You can only assign roles below your own role level.");
      return;
    }

    if (editingEmployee && !canManageEmployee(editingEmployee)) {
      alert("You can only manage employees below your role level.");
      return;
    }

    if (editingEmployee) {
      const { error } = await supabase
        .from("employees")
        .update({
          name: employeeName.trim(),
          email: employeeEmail.trim() || null,
          role: employeeRole,
          app_role:
            employeeRole === "Manager" ||
            employeeRole === "Accountant" ||
            employeeRole === "Admin"
              ? employeeRole
              : "Staff",
        })
        .eq("id", editingEmployee.id);

      if (error) {
        alert(error.message);
        return;
      }
    } else {
      const { error } = await supabase.from("employees").insert({
        name: employeeName.trim(),
        email: employeeEmail.trim() || null,
        role: employeeRole,
        app_role:
          employeeRole === "Manager" ||
          employeeRole === "Accountant" ||
          employeeRole === "Admin"
            ? employeeRole
            : "Staff",
        status: "Active",
      });

      if (error) {
        alert(error.message);
        return;
      }
    }

    setShowEmployeeModal(false);
    await loadEmployees();
  }

  async function toggleEmployee(employee: Employee) {
    if (!canManageEmployee(employee)) {
      alert("You can only deactivate or reactivate employees below your role level.");
      return;
    }

    const newStatus =
      employee.status === "Active" ? "Inactive" : "Active";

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

    await loadEmployees();

    if (selectedEmployee?.id === employee.id) {
      setSelectedEmployee({
        ...employee,
        status: newStatus,
      });
    }
  }

  async function inviteEmployee(employee: Employee) {
    if (!canManageEmployee(employee)) {
      alert("You can only invite employees below your role level.");
      return;
    }

    if (!employee.email) {
      alert("This employee does not have an email address.");
      return;
    }

    if (employee.auth_user_id) {
      alert("This employee already has a WorkRadar login linked.");
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      alert("Your session has expired. Please sign in again.");
      return;
    }

    const response = await fetch("/api/invite-employee", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        employeeId: employee.id,
        email: employee.email,
        name: employee.name,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.error || "Could not send invitation.");
      return;
    }

    alert("Invitation sent successfully!");
    await loadEmployees();
  }

  async function resendSetupEmail(employee: Employee) {
    if (!canManageEmployee(employee)) {
      alert("You can only manage employees below your role level.");
      return;
    }

    if (!employee.email) {
      alert("This employee does not have an email address.");
      return;
    }

    if (!employee.auth_user_id) {
      alert("Send the first invitation before resending a setup email.");
      return;
    }

    if (employee.account_setup_complete) {
      alert("This employee's login is already active.");
      return;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(
      employee.email,
      {
        redirectTo:
          "https://workradar-iota.vercel.app/set-password",
      }
    );

    if (error) {
      alert("Could not resend setup email: " + error.message);
      return;
    }

    alert(
      "Setup email sent again. Ask the employee to check their inbox and spam folder."
    );
  }

  async function deleteEmployee(employee: Employee) {
    if (!canManageEmployee(employee)) {
      alert("You can only delete employees below your role level.");
      return;
    }

    if (employee.auth_user_id === user?.id) {
      alert("You cannot delete your own employee record while you are signed in.");
      return;
    }

    const yes = window.confirm(
      `Permanently delete ${employee.name}?\n\nTheir WorkRadar login will also be removed. Their past tasks will remain, but they will become unassigned. This cannot be undone.`
    );

    if (!yes) return;

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      alert("Your session has expired. Please sign in again.");
      return;
    }

    const response = await fetch("/api/delete-employee", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        employeeId: employee.id,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.error || "Could not delete employee.");
      return;
    }

    if (selectedEmployee?.id === employee.id) {
      setSelectedEmployee(null);
    }

    await Promise.all([loadEmployees(), loadTasks()]);

    alert("Employee and WorkRadar login deleted.");
  }

  // -----------------------------
  // CLIENTS
  // -----------------------------

  function openNewClient() {
    setEditingClient(null);
    setClientName("");
    setClientContact("");
    setClientPhone("");
    setClientEmail("");
    setClientNotes("");
    setShowClientModal(true);
  }

  function openEditClient(client: Client) {
    setEditingClient(client);

    setClientName(client.name);
    setClientContact(client.contact_person || "");
    setClientPhone(client.contact_number || "");
    setClientEmail(client.email || "");
    setClientNotes(client.notes || "");

    setShowClientModal(true);
  }

  async function saveClient(e: React.FormEvent) {
    e.preventDefault();

    if (!clientName.trim()) {
      alert("Client name is required.");
      return;
    }

    if (editingClient) {
      const { error } = await supabase
        .from("clients")
        .update({
          name: clientName.trim(),
          contact_person: clientContact.trim() || null,
          contact_number: clientPhone.trim() || null,
          email: clientEmail.trim() || null,
          notes: clientNotes.trim() || null,
        })
        .eq("id", editingClient.id);

      if (error) {
        alert(error.message);
        return;
      }
    } else {
      const { error } = await supabase.from("clients").insert({
        name: clientName.trim(),
        contact_person: clientContact.trim() || null,
        contact_number: clientPhone.trim() || null,
        email: clientEmail.trim() || null,
        notes: clientNotes.trim() || null,
        status: "Active",
      });

      if (error) {
        alert(error.message);
        return;
      }
    }

    setShowClientModal(false);
    await loadClients();
  }

  async function toggleClient(client: Client) {
    const newStatus =
      client.status === "Active" ? "Inactive" : "Active";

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

    await loadClients();

    if (selectedClient?.id === client.id) {
      setSelectedClient({
        ...client,
        status: newStatus,
      });
    }
  }

  // -----------------------------
  // HELPERS
  // -----------------------------

  function getClientName(id: string | null) {
    if (!id) return "No client";

    return (
      clients.find((client) => client.id === id)?.name ||
      "Unknown Client"
    );
  }

  function getEmployeeName(id: string | null) {
    if (!id) return "Unassigned";

    return (
      employees.find((employee) => employee.id === id)?.name ||
      "Former Employee"
    );
  }

  function taskStatus(task: Task) {
    if (task.status === "Completed") {
      return {
        text: "COMPLETED",
        className: "bg-green-100 text-green-700",
      };
    }

    if (
      task.due_date &&
      task.due_date < new Date().toISOString().slice(0, 10)
    ) {
      return {
        text: "OVERDUE",
        className: "bg-red-100 text-red-700",
      };
    }

    if (
      task.due_date === new Date().toISOString().slice(0, 10)
    ) {
      return {
        text: "DUE TODAY",
        className: "bg-orange-100 text-orange-700",
      };
    }

    if (task.status === "In Progress") {
      return {
        text: "IN PROGRESS",
        className: "bg-blue-100 text-blue-700",
      };
    }

    return {
      text: "NOT STARTED",
      className: "bg-slate-100 text-slate-600",
    };
  }

  // -----------------------------
  // LOADING / LOGIN
  // -----------------------------

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="text-2xl font-bold">
            Work<span className="text-blue-600">Radar</span>
          </div>

          <p className="mt-2 text-sm text-slate-400">
            Loading...
          </p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-bold">
              Work<span className="text-blue-600">Radar</span>
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Accounting Work Management
            </p>
          </div>

          <form onSubmit={login} className="space-y-4">
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
              required
            />

            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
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
      </main>
    );
  }

  function localDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(
      2,
      "0"
    );
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  const today = localDateKey();

  function endOfCurrentWeekKey() {
    const now = new Date();
    const daysUntilSunday = (7 - now.getDay()) % 7;
    const end = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + daysUntilSunday
    );

    return localDateKey(end);
  }

  const endOfWeek = endOfCurrentWeekKey();

  const activeTasks = tasks.filter(
    (task) => task.status !== "Completed"
  );

  const completedTasks = tasks.filter(
    (task) => task.status === "Completed"
  );

  const overdueTasks = activeTasks.filter(
    (task) => task.due_date && task.due_date < today
  );

  const dueToday = activeTasks.filter(
    (task) => task.due_date === today
  );

  const unassignedTasks = activeTasks.filter(
    (task) => !task.assigned_to
  );

  const activeEmployees = employees.filter(
    (employee) => employee.status === "Active"
  );

  const activeClients = clients.filter(
    (client) => client.status === "Active"
  );

  const canManage =
    currentEmployee?.app_role === "Admin" ||
    currentEmployee?.app_role === "Manager" ||
    currentEmployee?.app_role === "Accountant" ||
    currentEmployee?.role === "Admin" ||
    currentEmployee?.role === "Manager" ||
    currentEmployee?.role === "Accountant";

  const canManageClients = canManage;

  function roleRank(role: string | null | undefined) {
    if (role === "Admin") return 4;
    if (role === "Manager") return 3;
    if (role === "Accountant") return 2;
    return 1;
  }

  const currentRole =
    currentEmployee?.role || currentEmployee?.app_role || "Other";

  const currentRoleRank = roleRank(currentRole);

  function canManageEmployee(employee: Employee) {
    if (!currentEmployee) return false;
    if (employee.id === currentEmployee.id) return false;

    return currentRoleRank > roleRank(employee.role || employee.app_role);
  }

  function canAssignRole(role: string) {
    return currentRoleRank > roleRank(role);
  }

  const normalizedClientSearch = clientSearch.trim().toLowerCase();

  const filteredClients = clients.filter((client) => {
    if (!normalizedClientSearch) return true;

    return [
      client.name,
      client.contact_person,
      client.contact_number,
      client.email,
      client.notes,
    ].some((value) =>
      (value || "").toLowerCase().includes(normalizedClientSearch)
    );
  });

  // -----------------------------
  // TASK CARD
  // -----------------------------

  function TaskCard({ task }: { task: Task }) {
    const badge = taskStatus(task);

    return (
      <div className="rounded-xl border bg-white p-4 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row">
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <h3 className="font-bold">{task.title}</h3>

              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${badge.className}`}
              >
                {badge.text}
              </span>
            </div>

            <p className="font-medium text-blue-700">
              {getClientName(task.client_id)}
            </p>

            {task.description && (
              <p className="mt-2 text-sm text-slate-600">
                {task.description}
              </p>
            )}

            <div className="mt-3 text-xs text-slate-400">
              Assigned to:{" "}
              <strong className="text-slate-600">
                {getEmployeeName(task.assigned_to)}
              </strong>
              {" • "}
              Due: {task.due_date || "No deadline"}
              {" • "}
              {task.priority}
              {" • "}
              {task.estimated_hours || 1}h
              {" • "}
              {task.task_type}
            </div>
          </div>

          <div className="flex flex-wrap items-start gap-2">
            {task.status === "Not Started" && (
              <button
                onClick={() => startTask(task.id)}
                className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
              >
                Start
              </button>
            )}

            {task.status !== "Completed" && (
              <button
                onClick={() => completeTask(task.id)}
                className="rounded-lg bg-green-50 px-3 py-2 text-xs font-bold text-green-700 hover:bg-green-100"
              >
                ✓ Complete
              </button>
            )}

            {canManage && (
              <button
                onClick={() => deleteTask(task.id)}
                className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
              >
                Delete
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // -----------------------------
  // DASHBOARD
  // -----------------------------

  function Dashboard() {
    return (
      <>
        <PageHeader
          title="Dashboard"
          subtitle="See what needs attention across the firm."
          button={canManage ? "+ Create Task" : undefined}
          onClick={canManage ? openTaskModal : undefined}
        />

        <div className="mb-7 grid grid-cols-2 gap-4 xl:grid-cols-5">
          <StatCard
            title="Overdue"
            number={overdueTasks.length}
            color="text-red-600"
          />

          <StatCard
            title="Due Today"
            number={dueToday.length}
            color="text-orange-500"
          />

          <StatCard
            title="Active Tasks"
            number={activeTasks.length}
          />

          <StatCard
            title="Unassigned"
            number={unassignedTasks.length}
            color="text-blue-600"
          />

          <StatCard
            title="Completed"
            number={completedTasks.length}
            color="text-green-600"
          />
        </div>

        <div
          className={
            canManage
              ? "grid gap-6 xl:grid-cols-3"
              : "grid gap-6"
          }
        >
          <div className={canManage ? "xl:col-span-2" : ""}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">
                Needs Attention
              </h2>

              <button
                onClick={() => setPage("tasks")}
                className="text-sm font-semibold text-blue-600"
              >
                View all
              </button>
            </div>

            <div className="space-y-3">
              {[...overdueTasks, ...dueToday]
                .slice(0, 8)
                .map((task) => (
                  <TaskCard key={task.id} task={task} />
                ))}

              {overdueTasks.length + dueToday.length === 0 && (
                <EmptyState text="Nothing urgent right now." />
              )}
            </div>
          </div>

          {canManage && (
            <div>
              <h2 className="mb-3 text-lg font-bold">
                Team Workload
              </h2>

              <div className="rounded-xl border bg-white p-5 shadow-sm">
                <div className="space-y-6">
                  {activeEmployees.map((employee) => {
                  const employeeTasks = activeTasks.filter(
                    (task) => task.assigned_to === employee.id
                  );

                  const hours = employeeTasks.reduce(
                    (total, task) =>
                      total + Number(task.estimated_hours || 0),
                    0
                  );

                  const workload = Math.round(
                    (hours / 40) * 100
                  );

                  return (
                    <div key={employee.id}>
                      <div className="mb-2 flex justify-between text-sm">
                        <button
                          onClick={() => {
                            setSelectedEmployee(employee);
                            setPage("team");
                          }}
                          className="font-bold hover:text-blue-600"
                        >
                          {employee.name}
                        </button>

                        <span
                          className={
                            workload >= 100
                              ? "font-bold text-red-600"
                              : workload >= 80
                              ? "font-bold text-orange-500"
                              : "text-slate-500"
                          }
                        >
                          {workload}%
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          style={{
                            width: `${Math.min(workload, 100)}%`,
                          }}
                          className={`h-full ${
                            workload >= 100
                              ? "bg-red-500"
                              : workload >= 80
                              ? "bg-orange-400"
                              : "bg-blue-500"
                          }`}
                        />
                      </div>

                      <p className="mt-1 text-xs text-slate-400">
                        {employeeTasks.length} active tasks •{" "}
                        {hours} estimated hours
                      </p>
                    </div>
                  );
                })}

                  {activeEmployees.length === 0 && (
                    <p className="text-sm text-slate-400">
                      Add employees to see workload.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </>
    );
  }

  function matchesTaskSearch(task: Task, search: string) {
    const query = search.trim().toLowerCase();
    if (!query) return true;

    const client = clients.find(
      (item) => item.id === task.client_id
    );

    const employee = employees.find(
      (item) => item.id === task.assigned_to
    );

    return [
      task.title,
      task.description,
      task.priority,
      task.status,
      task.task_type,
      task.due_date,
      String(task.estimated_hours ?? ""),
      client?.name,
      client?.contact_person,
      client?.contact_number,
      client?.email,
      employee?.name,
      employee?.email,
    ].some((value) =>
      String(value || "").toLowerCase().includes(query)
    );
  }

  function matchesTaskFilter(
    task: Task,
    filter: TaskFilter
  ) {
    if (filter === "All") return true;

    if (filter === "Unassigned") {
      return (
        !task.assigned_to &&
        task.status !== "Completed"
      );
    }

    if (filter === "Overdue") {
      return Boolean(
        task.status !== "Completed" &&
          task.due_date &&
          task.due_date < today
      );
    }

    if (filter === "Due Today") {
      return (
        task.status !== "Completed" &&
        task.due_date === today
      );
    }

    if (filter === "Due This Week") {
      return Boolean(
        task.status !== "Completed" &&
          task.due_date &&
          task.due_date >= today &&
          task.due_date <= endOfWeek
      );
    }

    return task.status === filter;
  }

  function sortTasksSmart(list: Task[]) {
    const priorityRank: Record<string, number> = {
      Urgent: 0,
      High: 1,
      Normal: 2,
    };

    return [...list].sort((a, b) => {
      function group(task: Task) {
        if (task.status === "Completed") return 4;
        if (task.due_date && task.due_date < today)
          return 0;
        if (task.due_date === today) return 1;
        if (task.due_date) return 2;
        return 3;
      }

      const groupDifference = group(a) - group(b);

      if (groupDifference !== 0) {
        return groupDifference;
      }

      if (a.due_date && b.due_date) {
        const dateDifference =
          a.due_date.localeCompare(b.due_date);

        if (dateDifference !== 0) {
          return dateDifference;
        }
      }

      const priorityDifference =
        (priorityRank[a.priority] ?? 9) -
        (priorityRank[b.priority] ?? 9);

      if (priorityDifference !== 0) {
        return priorityDifference;
      }

      return b.created_at.localeCompare(a.created_at);
    });
  }

  function FilterButtons({
    value,
    setValue,
    includeUnassigned = false,
  }: {
    value: TaskFilter;
    setValue: (filter: TaskFilter) => void;
    includeUnassigned?: boolean;
  }) {
    const filters: TaskFilter[] = [
      "All",
      ...(includeUnassigned
        ? (["Unassigned"] as TaskFilter[])
        : []),
      "Overdue",
      "Due Today",
      "Due This Week",
      "Not Started",
      "In Progress",
      "Completed",
    ];

    return (
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {filters.map((filter) => (
          <button
            key={filter}
            onClick={() => setValue(filter)}
            className={`whitespace-nowrap rounded-full border px-3 py-2 text-xs font-bold ${
              value === filter
                ? "border-blue-600 bg-blue-600 text-white"
                : "bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {filter}
          </button>
        ))}
      </div>
    );
  }

  function RecurringSchedulesPanel() {
    if (!canManage) return null;

    return (
      <details className="mb-6 rounded-xl border bg-white shadow-sm">
        <summary className="cursor-pointer px-5 py-4 font-bold">
          Recurring Schedules ({recurringTasks.length})
        </summary>

        <div className="border-t p-5">
          <p className="mb-4 text-sm text-slate-500">
            Future tasks are generated automatically before
            their due date. Pausing a schedule does not delete
            tasks that already exist.
          </p>

          <div className="space-y-3">
            {recurringTasks.map((schedule) => (
              <div
                key={schedule.id}
                className="rounded-xl border p-4"
              >
                <div className="flex flex-col justify-between gap-3 md:flex-row">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold">
                        {schedule.title}
                      </p>

                      <span
                        className={`rounded-full px-2 py-1 text-[10px] font-bold ${
                          schedule.active
                            ? "bg-green-50 text-green-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {schedule.active
                          ? "ACTIVE"
                          : "PAUSED"}
                      </span>
                    </div>

                    <p className="mt-1 text-sm font-medium text-blue-700">
                      {getClientName(schedule.client_id)}
                    </p>

                    <p className="mt-2 text-xs text-slate-500">
                      {schedule.recurrence}
                      {" • "}Next due:{" "}
                      {schedule.next_due_date}
                      {" • "}Creates{" "}
                      {schedule.generate_days_before} day
                      {schedule.generate_days_before === 1
                        ? ""
                        : "s"}{" "}
                      before
                      {" • "}Assigned to:{" "}
                      {getEmployeeName(
                        schedule.assigned_to
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() =>
                        toggleRecurringSchedule(schedule)
                      }
                      className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold hover:bg-slate-200"
                    >
                      {schedule.active
                        ? "Pause"
                        : "Resume"}
                    </button>

                    <button
                      onClick={() =>
                        deleteRecurringSchedule(schedule)
                      }
                      className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      Delete Schedule
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {recurringTasks.length === 0 && (
              <EmptyState text="No recurring schedules yet. Create a task and choose a repeat schedule." />
            )}
          </div>
        </div>
      </details>
    );
  }

  // -----------------------------
  // TASK PAGE
  // -----------------------------

  function TasksPage() {
    const filteredTasks = sortTasksSmart(
      tasks.filter(
        (task) =>
          matchesTaskSearch(task, taskSearch) &&
          matchesTaskFilter(task, taskFilter)
      )
    );

    const filteredActive = filteredTasks.filter(
      (task) => task.status !== "Completed"
    );

    const filteredCompleted = filteredTasks.filter(
      (task) => task.status === "Completed"
    );

    return (
      <>
        <PageHeader
          title="Tasks"
          subtitle="Search, filter, and review work across the firm."
          button={canManage ? "+ Create Task" : undefined}
          onClick={canManage ? openTaskModal : undefined}
        />

        <div className="mb-5">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
              🔎
            </span>

            <input
              type="search"
              value={taskSearch}
              onChange={(e) =>
                setTaskSearch(e.target.value)
              }
              placeholder="Search task, client, employee, status, priority or due date..."
              className="w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-sm shadow-sm outline-none focus:border-blue-500"
            />
          </div>

          <p className="mt-2 text-xs text-slate-400">
            Showing {filteredTasks.length} of{" "}
            {tasks.length} visible tasks
          </p>
        </div>

        <FilterButtons
          value={taskFilter}
          setValue={setTaskFilter}
          includeUnassigned
        />

        <div className="mb-5 flex flex-wrap gap-3 text-sm">
          <span className="rounded-lg bg-white px-4 py-2 shadow-sm">
            Active:{" "}
            <strong>{filteredActive.length}</strong>
          </span>

          <span className="rounded-lg bg-white px-4 py-2 shadow-sm">
            Completed:{" "}
            <strong>{filteredCompleted.length}</strong>
          </span>

          <span className="rounded-lg bg-white px-4 py-2 shadow-sm">
            Results:{" "}
            <strong>{filteredTasks.length}</strong>
          </span>
        </div>

        <RecurringSchedulesPanel />

        <div className="space-y-3">
          {filteredTasks.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}

          {tasks.length === 0 && (
            <EmptyState text="No tasks have been created yet." />
          )}

          {tasks.length > 0 &&
            filteredTasks.length === 0 && (
              <EmptyState text="No tasks match your search or selected filter." />
            )}
        </div>
      </>
    );
  }

  // -----------------------------
  // MY TASKS PAGE
  // -----------------------------

  function MyTasksPage() {
    const myTasks = currentEmployee
      ? tasks.filter(
          (task) =>
            task.assigned_to === currentEmployee.id
        )
      : [];

    const filteredMyTasks = sortTasksSmart(
      myTasks.filter(
        (task) =>
          matchesTaskSearch(task, myTaskSearch) &&
          matchesTaskFilter(task, myTaskFilter)
      )
    );

    const myActive = filteredMyTasks.filter(
      (task) => task.status !== "Completed"
    );

    const myCompleted = filteredMyTasks.filter(
      (task) => task.status === "Completed"
    );

    const myOverdue = filteredMyTasks.filter(
      (task) =>
        task.status !== "Completed" &&
        task.due_date &&
        task.due_date < today
    );

    return (
      <>
        <PageHeader
          title="My Tasks"
          subtitle="Everything currently delegated to you."
        />

        <div className="mb-5">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
              🔎
            </span>

            <input
              type="search"
              value={myTaskSearch}
              onChange={(e) =>
                setMyTaskSearch(e.target.value)
              }
              placeholder="Search your task, client, status, priority or due date..."
              className="w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-sm shadow-sm outline-none focus:border-blue-500"
            />
          </div>

          <p className="mt-2 text-xs text-slate-400">
            Showing {filteredMyTasks.length} of{" "}
            {myTasks.length} tasks assigned to you
          </p>
        </div>

        <FilterButtons
          value={myTaskFilter}
          setValue={setMyTaskFilter}
        />

        <div className="mb-5 flex flex-wrap gap-3 text-sm">
          <span className="rounded-lg bg-white px-4 py-2 shadow-sm">
            Active: <strong>{myActive.length}</strong>
          </span>

          <span className="rounded-lg bg-red-50 px-4 py-2 text-red-700 shadow-sm">
            Overdue: <strong>{myOverdue.length}</strong>
          </span>

          <span className="rounded-lg bg-white px-4 py-2 shadow-sm">
            Completed:{" "}
            <strong>{myCompleted.length}</strong>
          </span>

          <span className="rounded-lg bg-white px-4 py-2 shadow-sm">
            Results:{" "}
            <strong>{filteredMyTasks.length}</strong>
          </span>
        </div>

        <div className="space-y-3">
          {filteredMyTasks.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}

          {myTasks.length === 0 && (
            <EmptyState text="No tasks are currently assigned to you." />
          )}

          {myTasks.length > 0 &&
            filteredMyTasks.length === 0 && (
              <EmptyState text="No assigned tasks match your search or selected filter." />
            )}
        </div>
      </>
    );
  }

  // -----------------------------
  // CLIENT PAGE
  // -----------------------------

  function ClientsPage() {
    if (selectedClient) {
      const clientTasks = tasks.filter(
        (task) => task.client_id === selectedClient.id
      );

      const clientActive = clientTasks.filter(
        (task) => task.status !== "Completed"
      );

      const clientCompleted = clientTasks.filter(
        (task) => task.status === "Completed"
      );

      return (
        <>
          <button
            onClick={() => setSelectedClient(null)}
            className="mb-5 text-sm font-bold text-blue-600"
          >
            ← Back to Clients
          </button>

          <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row">
            <div>
              <h1 className="text-3xl font-bold">
                {selectedClient.name}
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                {selectedClient.status}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {canManageClients && (
                <button
                  onClick={() => openEditClient(selectedClient)}
                  className="rounded-lg bg-slate-100 px-5 py-3 font-bold text-slate-700 hover:bg-slate-200"
                >
                  Edit Client
                </button>
              )}

              {canManage && (
                <button
                  onClick={openTaskModal}
                  className="rounded-lg bg-blue-600 px-5 py-3 font-bold text-white"
                >
                  + Create Task
                </button>
              )}
            </div>
          </div>

          <div className="mb-7 grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <h2 className="mb-4 text-lg font-bold">
                Contact Information
              </h2>

              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Contact Person
                  </p>
                  <p className="mt-1 text-slate-700">
                    {selectedClient.contact_person || "Not provided"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Contact Number
                  </p>
                  <p className="mt-1 text-slate-700">
                    {selectedClient.contact_number || "Not provided"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Email
                  </p>
                  <p className="mt-1 break-all text-slate-700">
                    {selectedClient.email || "Not provided"}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <h2 className="mb-2 text-lg font-bold">
                Client Information / Notes
              </h2>

              <p className="mb-4 text-xs text-slate-400">
                Internal reference details such as TIN, SSS, registration
                information, filing notes, instructions, and other client
                information.
              </p>

              <div className="max-h-[420px] overflow-y-auto rounded-lg bg-slate-50 p-4">
                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                  {selectedClient.notes ||
                    "No additional client information has been added yet."}
                </p>
              </div>
            </div>
          </div>

          <div className="mb-7 grid grid-cols-3 gap-3">
            <StatCard
              title="Active"
              number={clientActive.length}
            />

            <StatCard
              title="Completed"
              number={clientCompleted.length}
              color="text-green-600"
            />

            <StatCard
              title="Total"
              number={clientTasks.length}
            />
          </div>

          <h2 className="mb-3 text-lg font-bold">
            Client Tasks
          </h2>

          <div className="space-y-3">
            {clientTasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}

            {clientTasks.length === 0 && (
              <EmptyState text="No tasks for this client yet." />
            )}
          </div>
        </>
      );
    }

    return (
      <>
        <PageHeader
          title="Clients"
          subtitle="Every client and the work being handled for them."
          button={canManageClients ? "+ Add Client" : undefined}
          onClick={canManageClients ? openNewClient : undefined}
        />

        <div className="mb-5">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
              🔎
            </span>

            <input
              type="search"
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              placeholder="Search clients, contacts, email, phone or notes..."
              className="w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-sm shadow-sm outline-none focus:border-blue-500"
            />
          </div>

          <p className="mt-2 text-xs text-slate-400">
            Showing {filteredClients.length} of {clients.length} clients
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {filteredClients.map((client) => {
            const clientTasks = tasks.filter(
              (task) => task.client_id === client.id
            );

            const activeCount = clientTasks.filter(
              (task) => task.status !== "Completed"
            ).length;

            const overdueCount = clientTasks.filter(
              (task) =>
                task.status !== "Completed" &&
                task.due_date &&
                task.due_date < today
            ).length;

            return (
              <div
                key={client.id}
                className={`rounded-xl border bg-white p-5 shadow-sm ${
                  client.status !== "Active"
                    ? "opacity-60"
                    : ""
                }`}
              >
                <div className="mb-4 flex justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold">
                      {client.name}
                    </h3>

                    <p className="text-xs text-slate-400">
                      {client.status}
                    </p>

                    <div className="mt-3 space-y-1 text-xs text-slate-500">
                      <p>
                        <span className="font-semibold">Contact:</span>{" "}
                        {client.contact_person || "Not provided"}
                      </p>
                      <p>
                        <span className="font-semibold">Phone:</span>{" "}
                        {client.contact_number || "Not provided"}
                      </p>
                      <p className="break-all">
                        <span className="font-semibold">Email:</span>{" "}
                        {client.email || "Not provided"}
                      </p>
                    </div>
                  </div>

                  {overdueCount > 0 && (
                    <span className="h-fit rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                      {overdueCount} overdue
                    </span>
                  )}
                </div>

                <div className="mb-5 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-xl font-bold">
                      {activeCount}
                    </div>

                    <div className="text-xs text-slate-400">
                      Active Tasks
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-xl font-bold">
                      {clientTasks.length}
                    </div>

                    <div className="text-xs text-slate-400">
                      Total Tasks
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setSelectedClient(client)}
                    className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white"
                  >
                    Open Client
                  </button>

                  {canManageClients && (
                    <>
                      <button
                        onClick={() => openEditClient(client)}
                        className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold"
                      >
                        Edit
                      </button>

                      <button
                        onClick={() => toggleClient(client)}
                        className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold"
                      >
                        {client.status === "Active"
                          ? "Deactivate"
                          : "Reactivate"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {clients.length === 0 && (
            <EmptyState text="No clients yet. Add your first client." />
          )}

          {clients.length > 0 && filteredClients.length === 0 && (
            <EmptyState text="No clients match your search." />
          )}
        </div>
      </>
    );
  }

  // -----------------------------
  // TEAM PAGE
  // -----------------------------

  function TeamPage() {
    if (!canManage) {
      return (
        <EmptyState text="Only Admins, Managers, and Accountants can access Team management." />
      );
    }

    if (selectedEmployee) {
      const employeeTasks = tasks.filter(
        (task) => task.assigned_to === selectedEmployee.id
      );

      const employeeActive = employeeTasks.filter(
        (task) => task.status !== "Completed"
      );

      const hours = employeeActive.reduce(
        (total, task) =>
          total + Number(task.estimated_hours || 0),
        0
      );

      return (
        <>
          <button
            onClick={() => setSelectedEmployee(null)}
            className="mb-5 text-sm font-bold text-blue-600"
          >
            ← Back to Team
          </button>

          <div className="mb-7">
            <h1 className="text-3xl font-bold">
              {selectedEmployee.name}
            </h1>

            <p className="mt-1 text-slate-500">
              {selectedEmployee.role} • {selectedEmployee.status}
            </p>

            {selectedEmployee.email && (
              <p className="text-sm text-slate-400">
                {selectedEmployee.email}
              </p>
            )}
          </div>

          <div className="mb-7 grid grid-cols-3 gap-3">
            <StatCard
              title="Active Tasks"
              number={employeeActive.length}
            />

            <StatCard
              title="Est. Hours"
              number={hours}
            />

            <StatCard
              title="Completed"
              number={
                employeeTasks.filter(
                  (task) => task.status === "Completed"
                ).length
              }
              color="text-green-600"
            />
          </div>

          <h2 className="mb-3 text-lg font-bold">
            Assigned Tasks
          </h2>

          <div className="space-y-3">
            {employeeTasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}

            {employeeTasks.length === 0 && (
              <EmptyState text="No tasks assigned to this employee." />
            )}
          </div>
        </>
      );
    }

    return (
      <>
        <PageHeader
          title="Team"
          subtitle="Manage employees and monitor their workload."
          button="+ Add Employee"
          onClick={openNewEmployee}
        />

        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {employees.map((employee) => {
            const employeeTasks = activeTasks.filter(
              (task) => task.assigned_to === employee.id
            );

            const hours = employeeTasks.reduce(
              (total, task) =>
                total + Number(task.estimated_hours || 0),
              0
            );

            const workload = Math.round((hours / 40) * 100);

            return (
              <div
                key={employee.id}
                className={`rounded-xl border bg-white p-5 shadow-sm ${
                  employee.status !== "Active"
                    ? "opacity-60"
                    : ""
                }`}
              >
                <div className="mb-5 flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-bold">
                      {employee.name}
                    </h3>

                    <p className="text-sm text-slate-500">
                      {employee.role}
                    </p>

                    <p className="text-xs text-slate-400">
                      {employee.status}
                    </p>

                    <p className="mt-1 text-xs font-medium">
                      {!employee.auth_user_id ? (
                        <span className="text-slate-400">
                          {employee.email
                            ? "No login yet"
                            : "No login email"}
                        </span>
                      ) : employee.account_setup_complete ? (
                        <span className="text-green-600">
                          ✓ Login Active
                        </span>
                      ) : (
                        <span className="text-orange-500">
                          Invitation Sent — Pending Setup
                        </span>
                      )}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      workload >= 100
                        ? "bg-red-100 text-red-700"
                        : workload >= 80
                        ? "bg-orange-100 text-orange-700"
                        : "bg-green-100 text-green-700"
                    }`}
                  >
                    {workload}%
                  </span>
                </div>

                <div className="mb-2 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{
                      width: `${Math.min(workload, 100)}%`,
                    }}
                    className={`h-full ${
                      workload >= 100
                        ? "bg-red-500"
                        : workload >= 80
                        ? "bg-orange-400"
                        : "bg-blue-500"
                    }`}
                  />
                </div>

                <p className="mb-5 text-xs text-slate-400">
                  {employeeTasks.length} active tasks • {hours}h
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setSelectedEmployee(employee)}
                    className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white"
                  >
                    View Work
                  </button>

                  {canManageEmployee(employee) && (
                    <>
                      <button
                        onClick={() => openEditEmployee(employee)}
                        className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold"
                      >
                        Edit
                      </button>

                      <button
                        onClick={() => toggleEmployee(employee)}
                        className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold"
                      >
                        {employee.status === "Active"
                          ? "Deactivate"
                          : "Reactivate"}
                      </button>

                      {!employee.auth_user_id && employee.email && (
                        <button
                          onClick={() => inviteEmployee(employee)}
                          className="rounded-lg bg-green-50 px-3 py-2 text-xs font-bold text-green-700 hover:bg-green-100"
                        >
                          Invite Login
                        </button>
                      )}

                      {employee.auth_user_id &&
                        !employee.account_setup_complete &&
                        employee.email && (
                          <>
                            <span className="rounded-lg bg-orange-50 px-3 py-2 text-xs font-bold text-orange-600">
                              Pending Setup
                            </span>

                            <button
                              onClick={() => resendSetupEmail(employee)}
                              className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                            >
                              Resend Setup Email
                            </button>
                          </>
                        )}

                      <button
                        onClick={() => deleteEmployee(employee)}
                        className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                      >
                        Delete
                      </button>
                    </>
                  )}

                  {employee.account_setup_complete && (
                    <span className="rounded-lg bg-green-50 px-3 py-2 text-xs font-bold text-green-700">
                      ✓ Login Active
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {employees.length === 0 && (
            <EmptyState text="No employees yet. Add your first team member." />
          )}
        </div>
      </>
    );
  }

  // -----------------------------
  // CALENDAR
  // -----------------------------

  function CalendarPage() {
    const datedTasks = tasks
      .filter((task) => task.due_date)
      .sort((a, b) =>
        (a.due_date || "").localeCompare(b.due_date || "")
      );

    return (
      <>
        <PageHeader
          title="Calendar"
          subtitle="Upcoming client deadlines."
        />

        <div className="space-y-3">
          {datedTasks.map((task) => (
            <div
              key={task.id}
              className="flex flex-col justify-between gap-3 rounded-xl border bg-white p-4 shadow-sm md:flex-row"
            >
              <div>
                <p className="text-sm font-bold text-blue-600">
                  {task.due_date}
                </p>

                <p className="font-bold">{task.title}</p>

                <p className="text-sm text-slate-500">
                  {getClientName(task.client_id)} •{" "}
                  {getEmployeeName(task.assigned_to)}
                </p>
              </div>

              <span
                className={`h-fit rounded-full px-3 py-1 text-xs font-bold ${
                  taskStatus(task).className
                }`}
              >
                {taskStatus(task).text}
              </span>
            </div>
          ))}

          {datedTasks.length === 0 && (
            <EmptyState text="No deadlines scheduled." />
          )}
        </div>
      </>
    );
  }

  // -----------------------------
  // ACTIVITY
  // -----------------------------

  function ActivityPage() {
    return (
      <>
        <PageHeader
          title="Activity"
          subtitle="Task activity tracking is connected and will be expanded next."
        />

        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <p className="text-slate-500">
            WorkRadar is already recording task creation,
            task starts and task completions in the activity
            database.
          </p>

          <p className="mt-3 text-sm text-slate-400">
            In the next version we can display the complete
            activity timeline here.
          </p>
        </div>
      </>
    );
  }

  // -----------------------------
  // MAIN APPLICATION
  // -----------------------------

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="flex min-h-screen">

        {/* DESKTOP SIDEBAR */}
        <aside className="hidden w-64 shrink-0 bg-slate-950 p-5 text-white md:block">
          <div className="mb-8 text-2xl font-bold">
            Work<span className="text-blue-400">Radar</span>
          </div>

          <Navigation
            page={page}
            canManage={canManage}
            setPage={(newPage) => {
              setSelectedClient(null);
              setSelectedEmployee(null);
              setPage(newPage);
            }}
          />

          <div className="mt-10 border-t border-slate-800 pt-5">
            <p className="truncate text-xs text-slate-500">
              {user.email}
            </p>

            <button
              onClick={logout}
              className="mt-3 text-sm font-semibold text-slate-300 hover:text-white"
            >
              Sign Out
            </button>
          </div>
        </aside>

        {/* MOBILE HEADER */}
        <div className="fixed inset-x-0 top-0 z-30 flex h-16 items-center justify-between bg-slate-950 px-4 text-white md:hidden">
          <div>
            <div className="font-bold">
              Work<span className="text-blue-400">Radar</span>
            </div>
            <p className="max-w-[150px] truncate text-[10px] text-slate-400">
              {user.email}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {canManage && (
              <button
                onClick={openTaskModal}
                className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-bold"
              >
                + Task
              </button>
            )}

            <button
              onClick={logout}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-slate-200 hover:bg-slate-800 hover:text-white"
              title="Sign Out"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* CONTENT */}
        <section className="min-w-0 flex-1 p-4 pb-24 pt-20 md:p-8">
          {page === "dashboard" && Dashboard()}
          {page === "tasks" && TasksPage()}
          {page === "mytasks" && MyTasksPage()}
          {page === "clients" && ClientsPage()}
          {page === "team" && canManage && TeamPage()}
          {page === "calendar" && CalendarPage()}
          {page === "activity" && ActivityPage()}
        </section>

        {/* MOBILE NAV */}
        <div
          className={`fixed inset-x-0 bottom-0 z-30 grid ${
            canManage ? "grid-cols-6" : "grid-cols-5"
          } border-t bg-white p-2 shadow-xl md:hidden`}
        >
          <MobileNavButton
            label="Home"
            icon="🏠"
            active={page === "dashboard"}
            onClick={() => {
              setPage("dashboard");
              setSelectedClient(null);
              setSelectedEmployee(null);
            }}
          />

          <MobileNavButton
            label="Tasks"
            icon="✓"
            active={page === "tasks"}
            onClick={() => setPage("tasks")}
          />

          <MobileNavButton
            label="My Tasks"
            icon="📌"
            active={page === "mytasks"}
            onClick={() => setPage("mytasks")}
          />

          <MobileNavButton
            label="Clients"
            icon="👥"
            active={page === "clients"}
            onClick={() => {
              setPage("clients");
              setSelectedClient(null);
            }}
          />

          {canManage && (
            <MobileNavButton
              label="Team"
              icon="👤"
              active={page === "team"}
              onClick={() => {
                setPage("team");
                setSelectedEmployee(null);
              }}
            />
          )}

          <MobileNavButton
            label="Calendar"
            icon="📅"
            active={page === "calendar"}
            onClick={() => setPage("calendar")}
          />
        </div>
      </div>

      {/* CREATE TASK MODAL */}
      {canManage && showTaskModal && (
        <Modal
          title="Create Task"
          close={() => setShowTaskModal(false)}
        >
          <form onSubmit={createTask} className="space-y-4">
            <FormField label="Client">
              <select
                value={taskClient}
                onChange={(e) => setTaskClient(e.target.value)}
                className="input"
                required
              >
                <option value="">Select client...</option>

                {activeClients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Assign To">
              <select
                value={taskEmployee}
                onChange={(e) =>
                  setTaskEmployee(e.target.value)
                }
                className="input"
              >
                <option value="">Unassigned</option>

                {activeEmployees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name} — {employee.role}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Task">
              <input
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="input"
                placeholder="Example: BIR checking"
                required
              />
            </FormField>

            <FormField label="Description">
              <textarea
                value={taskDescription}
                onChange={(e) =>
                  setTaskDescription(e.target.value)
                }
                className="input"
                rows={3}
                placeholder="Instructions..."
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Priority">
                <select
                  value={taskPriority}
                  onChange={(e) =>
                    setTaskPriority(e.target.value)
                  }
                  className="input"
                >
                  <option>Normal</option>
                  <option>High</option>
                  <option>Urgent</option>
                </select>
              </FormField>

              <FormField label="Due Date">
                <input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) =>
                    setTaskDueDate(e.target.value)
                  }
                  className="input"
                />
              </FormField>

              <FormField label="Estimated Hours">
                <input
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={taskHours}
                  onChange={(e) => setTaskHours(e.target.value)}
                  className="input"
                />
              </FormField>

              <FormField label="Task Type">
                <select
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value)}
                  className="input"
                >
                  <option>Computer</option>
                  <option>Field / Client Visit</option>
                </select>
              </FormField>

              <FormField label="Repeat">
                <select
                  value={taskRecurrence}
                  onChange={(e) =>
                    setTaskRecurrence(e.target.value)
                  }
                  className="input"
                >
                  <option>None</option>
                  <option>Weekly</option>
                  <option>Monthly</option>
                  <option>Quarterly</option>
                  <option>Yearly</option>
                </select>
              </FormField>

              {taskRecurrence !== "None" && (
                <FormField label="Create Future Task">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      max="90"
                      value={taskGenerateDays}
                      onChange={(e) =>
                        setTaskGenerateDays(
                          e.target.value
                        )
                      }
                      className="input"
                    />
                    <span className="whitespace-nowrap text-xs text-slate-500">
                      days before due
                    </span>
                  </div>
                </FormField>
              )}
            </div>

            {taskRecurrence !== "None" && (
              <div className="rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                The task you are creating now is the first
                occurrence. WorkRadar will automatically create
                future {taskRecurrence.toLowerCase()} tasks before
                each due date.
              </div>
            )}

            <ModalButtons
              cancel={() => setShowTaskModal(false)}
              submit="Create Task"
            />
          </form>
        </Modal>
      )}

      {/* EMPLOYEE MODAL */}
      {canManage && showEmployeeModal && (
        <Modal
          title={
            editingEmployee ? "Edit Employee" : "Add Employee"
          }
          close={() => setShowEmployeeModal(false)}
        >
          <form onSubmit={saveEmployee} className="space-y-4">
            <FormField label="Name">
              <input
                value={employeeName}
                onChange={(e) =>
                  setEmployeeName(e.target.value)
                }
                className="input"
                required
              />
            </FormField>

            <FormField label="Email">
              <input
                type="email"
                value={employeeEmail}
                onChange={(e) =>
                  setEmployeeEmail(e.target.value)
                }
                className="input"
                placeholder="Optional for now"
              />
            </FormField>

            <FormField label="Role">
              <select
                value={employeeRole}
                onChange={(e) =>
                  setEmployeeRole(e.target.value)
                }
                className="input"
              >
                <option>Bookkeeper</option>
                {canAssignRole("Accountant") && (
                  <option>Accountant</option>
                )}
                {canAssignRole("Manager") && (
                  <option>Manager</option>
                )}
                <option>Field Staff</option>
                <option>Other</option>
              </select>
            </FormField>

            <ModalButtons
              cancel={() => setShowEmployeeModal(false)}
              submit={
                editingEmployee ? "Save Changes" : "Add Employee"
              }
            />
          </form>
        </Modal>
      )}

      {/* CLIENT MODAL */}
      {canManageClients && showClientModal && (
        <Modal
          title={editingClient ? "Edit Client" : "Add Client"}
          close={() => setShowClientModal(false)}
        >
          <form onSubmit={saveClient} className="space-y-4">
            <FormField label="Client Name">
              <input
                value={clientName}
                onChange={(e) =>
                  setClientName(e.target.value)
                }
                className="input"
                required
              />
            </FormField>

            <FormField label="Contact Person">
              <input
                value={clientContact}
                onChange={(e) =>
                  setClientContact(e.target.value)
                }
                className="input"
              />
            </FormField>

            <FormField label="Contact Number">
              <input
                value={clientPhone}
                onChange={(e) =>
                  setClientPhone(e.target.value)
                }
                className="input"
              />
            </FormField>

            <FormField label="Email">
              <input
                type="email"
                value={clientEmail}
                onChange={(e) =>
                  setClientEmail(e.target.value)
                }
                className="input"
              />
            </FormField>

            <FormField label="Client Information / Notes">
              <textarea
                value={clientNotes}
                onChange={(e) =>
                  setClientNotes(e.target.value)
                }
                className="input min-h-56 resize-y"
                rows={10}
                placeholder={`Enter any client details here.

Example:
TIN: 123-456-789-000
SSS Employer No.: ...
SEC / DTI details: ...
BIR registration details: ...
Authorized representative: ...
Filing instructions: ...
Other notes: ...`}
              />
              <p className="mt-2 text-xs text-slate-400">
                This is a free-form internal notes field with no app-level
                character limit. Use it for TIN, SSS, registration details,
                instructions, filing notes, and any other client information.
              </p>
            </FormField>

            <ModalButtons
              cancel={() => setShowClientModal(false)}
              submit={
                editingClient ? "Save Changes" : "Add Client"
              }
            />
          </form>
        </Modal>
      )}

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
          box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.08);
        }
      `}</style>
    </main>
  );
}

// -----------------------------
// SMALL UI COMPONENTS
// -----------------------------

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
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {subtitle}
        </p>
      </div>

      {button && onClick && (
        <button
          onClick={onClick}
          className="rounded-lg bg-blue-600 px-5 py-3 font-bold text-white hover:bg-blue-700"
        >
          {button}
        </button>
      )}
    </header>
  );
}

function StatCard({
  title,
  number,
  color = "text-slate-900",
}: {
  title: string;
  number: number;
  color?: string;
}) {
  return (
    <div className="rounded-xl border bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{title}</p>

      <p className={`mt-2 text-3xl font-bold ${color}`}>
        {number}
      </p>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed bg-white px-5 py-12 text-center text-sm text-slate-400">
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
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold">{title}</h2>

          <button
            onClick={close}
            className="text-2xl text-slate-400 hover:text-slate-700"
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
        className="rounded-lg bg-slate-100 px-5 py-3 font-bold hover:bg-slate-200"
      >
        Cancel
      </button>

      <button
        type="submit"
        className="rounded-lg bg-blue-600 px-5 py-3 font-bold text-white hover:bg-blue-700"
      >
        {submit}
      </button>
    </div>
  );
}

function Navigation({
  page,
  canManage,
  setPage,
}: {
  page: Page;
  canManage: boolean;
  setPage: (page: Page) => void;
}) {
  const items: {
    id: Page;
    icon: string;
    label: string;
  }[] = [
    { id: "dashboard", icon: "🏠", label: "Dashboard" },
    { id: "tasks", icon: "✓", label: "Tasks" },
    { id: "mytasks", icon: "📌", label: "My Tasks" },
    { id: "clients", icon: "👥", label: "Clients" },
    { id: "team", icon: "👤", label: "Team" },
    { id: "calendar", icon: "📅", label: "Calendar" },
    { id: "activity", icon: "↻", label: "Activity" },
  ];

  const visibleItems = items.filter(
    (item) => item.id !== "team" || canManage
  );

  return (
    <nav className="space-y-2">
      {visibleItems.map((item) => (
        <button
          key={item.id}
          onClick={() => setPage(item.id)}
          className={`w-full rounded-lg px-4 py-3 text-left text-sm ${
            page === item.id
              ? "bg-slate-800 text-white"
              : "text-slate-400 hover:bg-slate-900 hover:text-white"
          }`}
        >
          {item.icon} {item.label}
        </button>
      ))}
    </nav>
  );
}

function MobileNavButton({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center rounded-lg py-2 text-[10px] ${
        active
          ? "bg-blue-50 font-bold text-blue-600"
          : "text-slate-500"
      }`}
    >
      <span className="text-lg">{icon}</span>
      {label}
    </button>
  );
}