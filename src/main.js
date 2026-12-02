
import './style.css';
import { supabase } from './supabaseClient.js';

const $ = (id) => document.getElementById(id);

let rows = [];
let courses = [];
let departments = [];
let sessionVersion = 0;
let accessReady = false;

const say = (text) => {
  $('message').textContent = text;
};

// CLEAR STUDENT FORM
function clearForm() {
  $('student-form').reset();
  $('student-id').value = '';
}

// DISPLAY STUDENTS IN A TABLE
function render() {
  const term = $('search').value.trim().toLowerCase();
  const container = $('list');

  container.replaceChildren();

  const visible = rows.filter((s) =>
    `${s.student_no ?? ''} ${s.first_name ?? ''} ${s.last_name ?? ''}`
      .toLowerCase()
      .includes(term)
  );

  const table = document.createElement('table');
  table.className = 'student-table';

  // TABLE HEADER
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');

  const headers = [
    'Student ID',
    'Student No.',
    'First Name',
    'Last Name',
    'Year Level',
    'Email',
    'Course',
    'Department',
    'Updated',
    'Actions'
  ];

  headers.forEach((header) => {
    const th = document.createElement('th');
    th.textContent = header;
    headerRow.append(th);
  });

  thead.append(headerRow);
  table.append(thead);

  // TABLE BODY
  const tbody = document.createElement('tbody');

  if (visible.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');

    td.colSpan = headers.length;
    td.textContent = 'No matching records.';
    td.style.textAlign = 'center';

    tr.append(td);
    tbody.append(tr);
  }

  for (const s of visible) {
    const c = courses.find(
      (x) => String(x.course_id) === String(s.course_id)
    );

    const d = departments.find(
      (x) => String(x.department_id) === String(c?.department_id)
    );

    const tr = document.createElement('tr');

    const values = [
      s.id,
      s.student_no,
      s.first_name,
      s.last_name,
      s.year_level,
      s.email,
      c?.course_code ?? 'No course',
      d?.department_name ?? 'No department',
      s.updated_at ?? 'N/A'
    ];

    values.forEach((value) => {
      const td = document.createElement('td');
      td.textContent = value ?? '';
      tr.append(td);
    });

    // ACTIONS CELL
    const actions = document.createElement('td');

    // EDIT BUTTON
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Edit';

    edit.onclick = () => {
      $('student-id').value = s.id;
      $('student-no').value = s.student_no ?? '';
      $('first-name').value = s.first_name ?? '';
      $('last-name').value = s.last_name ?? '';
      $('year').value = s.year_level ?? '';
      $('student-email').value = s.email ?? '';
      $('course').value = s.course_id ?? '';

      say('Editing student. Change the details and click Save Student.');
      $('student-no').focus();
    };

    // DELETE BUTTON
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete';

    remove.onclick = async () => {
      if (!confirm(`Delete student ${s.student_no}?`)) {
        return;
      }

      try {
        const { data, error } = await supabase
          .from('student')
          .delete()
          .eq('id', s.id)
          .select('id');

        if (error) {
          say('Delete error: ' + error.message);
          return;
        }

        if (!data || data.length === 0) {
          say('Nothing deleted. Check your Supabase permissions.');
          return;
        }

        await load();
        say('Student deleted successfully.');
      } catch (error) {
        say('Delete error: ' + error.message);
      }
    };

    actions.append(edit, remove);
    tr.append(actions);
    tbody.append(tr);
  }

  table.append(tbody);

  // HORIZONTAL SCROLLING
  const wrapper = document.createElement('div');
  wrapper.className = 'table-wrapper';
  wrapper.append(table);

  container.append(wrapper);
}

// LOAD COURSES, DEPARTMENTS, AND STUDENTS
async function load(version = sessionVersion) {
  if (!accessReady) {
    say('Sign in first.');
    return false;
  }

  try {
    // LOAD COURSES
    const courseResult = await supabase
      .from('course')
      .select(
        'course_id, course_code, course_name, department_id'
      )
      .order('course_code');

    if (version !== sessionVersion) return false;

    if (courseResult.error) {
      say('Course loading error: ' + courseResult.error.message);
      return false;
    }

    courses = courseResult.data ?? [];

    // PRESERVE SELECTED COURSE
    const selectedCourse = $('course').value;

    $('course').replaceChildren(
      new Option('Choose a course', '')
    );

    for (const c of courses) {
      $('course').add(
        new Option(
          `${c.course_code} - ${c.course_name}`,
          c.course_id
        )
      );
    }

    $('course').value = selectedCourse;

    // LOAD DEPARTMENTS
    const departmentResult = await supabase
      .from('department')
      .select('department_id, department_name')
      .order('department_name');

    if (version !== sessionVersion) return false;

    if (departmentResult.error) {
      say('Department loading error: ' + departmentResult.error.message);
      return false;
    }

    departments = departmentResult.data ?? [];

    // LOAD STUDENTS
    const studentResult = await supabase
      .from('student')
      .select('*')
      .order('last_name');

    if (version !== sessionVersion) return false;

    if (studentResult.error) {
      rows = [];
      render();

      say('Student loading error: ' + studentResult.error.message);
      return false;
    }

    rows = studentResult.data ?? [];

    render();

    say(
      `${courses.length} courses, ` +
      `${departments.length} departments, and ` +
      `${rows.length} students loaded.`
    );

    return true;
  } catch (error) {
    say('Loading error: ' + error.message);
    return false;
  }
}

// CHECK LOGIN SESSION
async function syncSession() {
  const version = ++sessionVersion;

  const { data, error } =
    await supabase.auth.getSession();

  if (version !== sessionVersion) return;

  accessReady = !!data.session && !error;

  $('app').hidden = !accessReady;
  $('login').hidden = accessReady;

  $('auth-message').textContent =
    error?.message ??
    (accessReady
      ? `Signed in as ${data.session.user.email}`
      : 'Sign in to continue.');

  rows = [];
  courses = [];
  departments = [];

  $('list').replaceChildren();
  $('course').replaceChildren();
  $('report').textContent = '';

  clearForm();

  if (accessReady) {
    await load(version);
  }
}

// LOGIN
$('login').onsubmit = async (event) => {
  event.preventDefault();

  const { error } =
    await supabase.auth.signInWithPassword({
      email: $('email').value.trim(),
      password: $('password').value
    });

  if (error) {
    $('auth-message').textContent = error.message;
  } else {
    $('password').value = '';
    await syncSession();
  }
};

// REGISTER
$('register').onclick = async () => {
  if (!$('login').reportValidity()) return;

  const password = $('password').value;

  if (password.length < 8) {
    $('auth-message').textContent =
      'Use at least 8 characters.';
    return;
  }

  const { data, error } =
    await supabase.auth.signUp({
      email: $('email').value.trim(),
      password,
      options: {
        emailRedirectTo: window.location.origin
      }
    });

  $('auth-message').textContent = error
    ? error.message
    : (
        data.session
          ? 'Account created. Sign in is active.'
          : 'Check your email for confirmation, then sign in.'
      );

  if (!error) {
    $('password').value = '';
  }
};

// LOGOUT
$('logout').onclick = async () => {
  const { error } = await supabase.auth.signOut();

  if (error) {
    $('auth-message').textContent = error.message;
  } else {
    await syncSession();
  }
};

// SAVE OR UPDATE STUDENT
$('student-form').onsubmit = async (event) => {
  event.preventDefault();

  if (!accessReady) {
    say('Sign in first.');
    return;
  }

  const courseValue = $('course').value;

  const record = {
    student_no: $('student-no').value.trim(),
    first_name: $('first-name').value.trim(),
    last_name: $('last-name').value.trim(),
    year_level: Number($('year').value),
    email: $('student-email').value.trim(),
    course_id: Number(courseValue)
  };

  if (
    !record.student_no ||
    !record.first_name ||
    !record.last_name ||
    !record.email ||
    !courseValue ||
    !Number.isInteger(record.year_level) ||
    record.year_level < 1 ||
    record.year_level > 4 ||
    !Number.isInteger(record.course_id)
  ) {
    say('Complete all fields. Year must be 1 to 4.');
    return;
  }

  try {
    // PRIMARY KEY IS id
    const id = $('student-id').value;

    let query;

    if (id) {
      // UPDATE EXISTING STUDENT
      query = supabase
        .from('student')
        .update(record)
        .eq('id', id);
    } else {
      // INSERT NEW STUDENT
      query = supabase
        .from('student')
        .insert(record);
    }

    const { data, error } = await query.select('id');

    if (error) {
      say('Save error: ' + error.message);
      return;
    }

    if (!data || data.length === 0) {
      say('Nothing saved. Check your Supabase permissions.');
      return;
    }

    clearForm();

    const loaded = await load();

    if (loaded) {
      say('Student saved successfully.');
    }
  } catch (error) {
    say('Save error: ' + error.message);
  }
};

// CLEAR FORM
$('clear').onclick = clearForm;

// REFRESH
$('refresh').onclick = () => {
  load().catch((error) => say(error.message));
};

// SEARCH
$('search').oninput = render;

// COUNT STUDENTS BY COURSE
$('count').onclick = async () => {
  const courseId = $('course').value;

  if (!courseId) {
    say('Choose a course first.');
    return;
  }

  try {
    const { data, error } = await supabase.rpc(
      'count_students_by_course',
      {
        p_course_id: Number(courseId)
      }
    );

    $('report').textContent = error
      ? error.message
      : `Total students: ${data}`;
  } catch (error) {
    $('report').textContent = error.message;
  }
};

// AUTH LISTENER
supabase.auth.onAuthStateChange(() => {
  setTimeout(() => {
    syncSession().catch((error) => say(error.message));
  }, 0);
});

// INITIAL LOAD
syncSession().catch((error) => say(error.message));
