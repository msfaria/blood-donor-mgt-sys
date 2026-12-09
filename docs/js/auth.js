// Login / Register page
if (session.token && session.user) goHome(session.user);

const msg = document.getElementById('msg');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');

function goHome(user) {
  location.href = user.role === 'admin' ? 'admin.html' : 'search.html';
}

document.querySelectorAll('.tab').forEach((tab) =>
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
    loginForm.classList.toggle('hidden', tab.dataset.tab !== 'login');
    registerForm.classList.toggle('hidden', tab.dataset.tab !== 'register');
    hideMsg(msg);
  })
);

async function submit(form, path) {
  const button = form.querySelector('button');
  button.disabled = true;
  hideMsg(msg);
  try {
    const { token, user } = await api(path, { method: 'POST', body: formData(form) });
    session.save(token, user);
    goHome(user);
  } catch (err) {
    showMsg(msg, err.message);
  } finally {
    button.disabled = false;
  }
}

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  submit(loginForm, '/auth/login');
});

registerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  submit(registerForm, '/auth/register');
});
