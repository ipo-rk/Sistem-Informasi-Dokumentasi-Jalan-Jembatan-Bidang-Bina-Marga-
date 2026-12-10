function login(e){e.preventDefault();const f=e.target;
if(f.u.value==='admin'&&f.p.value==='admin123'){sessionStorage.sidok_login=1;location.href='dashboard.html'}
else Swal.fire('Login gagal','Demo: admin / admin123','error')}
