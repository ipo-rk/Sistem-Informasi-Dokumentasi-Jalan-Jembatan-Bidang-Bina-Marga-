function togglePasswordVisibility(button){
const password=document.getElementById('login-password'),visible=password.type==='password';
password.type=visible?'text':'password';
button.setAttribute('aria-label',visible?'Sembunyikan kata sandi':'Tampilkan kata sandi');
button.setAttribute('aria-pressed',String(visible));
const icon=button.querySelector('i');
icon.classList.toggle('fa-eye',!visible);
icon.classList.toggle('fa-eye-slash',visible)
}
function login(e){e.preventDefault();const f=e.target;
if(f.u.value==='admin'&&f.p.value==='admin123'){sessionStorage.sidok_login=1;location.href='dashboard.html'}
else Swal.fire('Login gagal','Demo: admin / admin123','error')}
