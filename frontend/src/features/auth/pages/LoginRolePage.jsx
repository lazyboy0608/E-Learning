import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiBookOpen, FiAward, FiCheck } from 'react-icons/fi';
import '../auth.css';

function LoginRolePage() {
  const navigate = useNavigate();
  const [role, setRole] = useState('student');

  const handleRoleChange = () => {
    if (role === 'teacher') {
      navigate('/login/teacher');
    } else {
      navigate('/login/student');
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-bg" />

      <header className="hp-header">
        <div className="hp-header-inner">
          <a href="/" className="hp-logo">
            <span className="hp-logo-mark" aria-hidden="true">
              <FiBookOpen />
            </span>
            <span className="hp-logo-text">SmartEdu</span>
          </a>

          <div className="hp-auth-btns" style={{ marginLeft: 'auto' }}>
            <button
              id="btn-home"
              type="button"
              className="hp-btn hp-btn-outline"
              onClick={() => navigate('/')}
            >
              Trang chủ
            </button>
            <button
              id="btn-register-login1"
              type="button"
              className="hp-btn hp-btn-solid"
              onClick={() => navigate('/register')}
            >
              Đăng ký
            </button>
          </div>
        </div>
      </header>

      <main className="login1-page-body">
        <div className="auth-container login1-container">
          <div className="auth-card login1-card">
            <h1 className="auth-title">Chào mừng đến với<br />hệ thống SmartEdu</h1>
            <p className="auth-subtitle">Chọn vai trò của bạn để tiếp tục</p>

            <div className="auth-field" style={{ marginTop: '0.5rem' }}>
              <label className="auth-label" htmlFor="role-select">Vai trò của bạn</label>
              <select
                id="role-select"
                className="auth-select"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="student">Tôi là học sinh</option>
                <option value="teacher">Tôi là giáo viên</option>
              </select>
            </div>

            <button
              id="btn-continue"
              type="button"
              className="auth-btn auth-btn-primary"
              onClick={handleRoleChange}
            >
              Tiếp tục
            </button>
          </div>

          <div className="login1-visual">
            <div className="l1-visual-shape" />
            <div className="l1-visual-content">
              <div className="l1-visual-icon" aria-hidden="true">
                <FiAward />
              </div>
              <h2 className="l1-visual-title">Bắt đầu hành trình học tập của bạn</h2>
              <ul className="l1-visual-list">
                <li><FiCheck aria-hidden="true" /> Kho bài tập &amp; Đề thi chuẩn GDPT</li>
                <li><FiCheck aria-hidden="true" /> Thầy cô đồng hành &amp; Nhận xét chi tiết</li>
                <li><FiCheck aria-hidden="true" /> Lộ trình học bài bản theo từng khối lớp</li>
                <li><FiCheck aria-hidden="true" /> Luyện tập chủ động mọi lúc, mọi nơi</li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default LoginRolePage;
