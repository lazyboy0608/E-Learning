import { useNavigate } from 'react-router-dom';
import {
  FiBookOpen,
  FiUsers,
  FiShield,
  FiClock,
  FiLayers,
  FiCheckCircle,
  FiFileText,
  FiGlobe,
  FiCpu,
  FiCompass,
} from 'react-icons/fi';
import '../home.css';

function HomePage() {
  const navigate = useNavigate();

  const subjects = [
    { icon: <FiLayers aria-hidden="true" />, name: 'Toán học', level: 'Lớp 1 - 12' },
    { icon: <FiBookOpen aria-hidden="true" />, name: 'Tiếng Việt / Ngữ Văn', level: 'Lớp 1 - 12' },
    { icon: <FiGlobe aria-hidden="true" />, name: 'Tiếng Anh', level: 'Chương trình GDPT' },
    { icon: <FiCompass aria-hidden="true" />, name: 'Khoa học Tự nhiên', level: 'Vật lý, Hóa, Sinh' },
    { icon: <FiFileText aria-hidden="true" />, name: 'Lịch sử & Địa lý', level: 'Chương trình mới' },
    { icon: <FiCpu aria-hidden="true" />, name: 'Tin học', level: 'Kỹ năng số' },
  ];

  const capabilities = [
    {
      icon: <FiUsers aria-hidden="true" />,
      title: 'Quản lý lớp học & Tài liệu',
      desc: 'Giáo viên tạo lớp bằng mã tham gia riêng, duyệt học sinh, đăng tải tài liệu học tập và thông báo trực tiếp đến từng lớp.',
    },
    {
      icon: <FiLayers aria-hidden="true" />,
      title: '4 Dạng bài tập tương tác',
      desc: 'Hỗ trợ Trắc nghiệm nhiều lựa chọn (Option ID), Điền khuyết, Nối cặp đôi và Điền bảng dữ liệu phù hợp các môn phổ thông.',
    },
    {
      icon: <FiCheckCircle aria-hidden="true" />,
      title: 'Ôn tập tự do & Chấm điểm tức thì',
      desc: 'Học sinh luyện tập không áp lực thời gian, xem ngay đáp án đúng và lời giải thích chi tiết sau mỗi câu hỏi.',
    },
  ];

  return (
    <div className="homepage">
      {/* Header */}
      <header className="hp-header">
        <div className="hp-header-inner">
          <a href="#top" className="hp-logo">
            <span className="hp-logo-mark" aria-hidden="true">
              <FiBookOpen />
            </span>
            <span className="hp-logo-text">SmartEdu</span>
          </a>

          <nav className="hp-nav" aria-label="Điều hướng trang chủ">
            <a href="#about" className="hp-nav-link">Giới thiệu</a>
            <a href="#subjects" className="hp-nav-link">Môn học</a>
            <a href="#features" className="hp-nav-link">Tính năng</a>
          </nav>

          <div className="hp-auth-btns">
            <button
              id="btn-login"
              type="button"
              className="hp-btn hp-btn-outline"
              onClick={() => navigate('/login')}
            >
              Đăng nhập
            </button>
            <button
              id="btn-register"
              type="button"
              className="hp-btn hp-btn-solid"
              onClick={() => navigate('/register')}
            >
              Đăng ký
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="hp-hero">
          <div className="hp-hero-content">
            <h1 className="hp-hero-title">
              Học tập chủ động,
              <br />
              <span className="hp-hero-title-accent">Vững bước tương lai</span>
            </h1>
            <p className="hp-hero-desc">
              Hệ thống học tập và kiểm tra trực tuyến bám sát chương trình Giáo dục phổ thông.
              Tổ chức lớp học, giao bài ôn tập, chấm điểm tự động và lưu trữ lịch sử bài thi minh bạch.
            </p>
            <div className="hp-hero-actions">
              <button
                type="button"
                className="hp-btn hp-btn-primary hp-btn-lg"
                onClick={() => navigate('/login/student')}
              >
                <FiBookOpen aria-hidden="true" />
                Tham gia lớp học
              </button>
              <button
                type="button"
                className="hp-btn hp-btn-secondary hp-btn-lg"
                onClick={() => navigate('/login/teacher')}
              >
                <FiUsers aria-hidden="true" />
                Dành cho Giáo viên
              </button>
            </div>
          </div>

          {/* Grounded Sample Exam Preview */}
          <div className="hp-hero-preview" aria-label="Minh họa giao diện làm bài thi">
            <div className="hp-exam-card">
              <div className="hp-exam-header">
                <div>
                  <span className="hp-exam-tag">Mẫu giao diện đề thi</span>
                  <p className="hp-exam-title">Kiểm tra Toán lớp 1</p>
                </div>
                <span className="hp-exam-timer">
                  <FiClock aria-hidden="true" /> 15:00
                </span>
              </div>

              <div className="hp-exam-body">
                <p className="hp-exam-q">Câu 1: Kết quả của phép tính 3 + 2 là bao nhiêu?</p>
                <div className="hp-exam-options">
                  <div className="hp-exam-opt">
                    <span className="hp-opt-letter">A</span>
                    <span>4</span>
                  </div>
                  <div className="hp-exam-opt is-selected">
                    <span className="hp-opt-letter">B</span>
                    <span>5</span>
                  </div>
                  <div className="hp-exam-opt">
                    <span className="hp-opt-letter">C</span>
                    <span>6</span>
                  </div>
                </div>
              </div>

              <div className="hp-exam-footer">
                <span>Tự động lưu bài làm</span>
                <span>Chấm điểm ngay sau khi nộp</span>
              </div>
            </div>
          </div>
        </section>

        {/* Giới thiệu tổng quan (#about - fix broken anchor R-24/R-26) */}
        <section id="about" className="hp-about-section">
          <div className="hp-section-inner hp-about-grid">
            <div className="hp-about-lead">
              <h2 className="hp-section-title">Thiết kế cho môi trường học đường phổ thông</h2>
              <p className="hp-about-text">
                SmartEdu kết nối trực tiếp ba vai trò Quản trị viên, Giáo viên và Học sinh trên một
                nền tảng thống nhất, giúp việc giao bài, làm bài thi và theo dõi kết quả diễn ra rõ ràng.
              </p>
            </div>
            <div className="hp-role-list">
              <div className="hp-role-row">
                <strong>Học sinh:</strong> Tham gia lớp bằng mã lớp, ôn tập tự do và xem lại bài thi đã nộp.
              </div>
              <div className="hp-role-row">
                <strong>Giáo viên:</strong> Soạn ngân hàng câu hỏi, cấu hình đề thi đảo câu hỏi và đáp án, xuất bảng điểm Excel.
              </div>
              <div className="hp-role-row">
                <strong>Quản trị viên:</strong> Quản lý danh mục môn học, tài khoản và ngân hàng đề thi chuẩn toàn trường.
              </div>
            </div>
          </div>
        </section>

        {/* Dải các môn học phổ thông */}
        <section id="subjects" className="hp-subjects-section">
          <div className="hp-section-inner">
            <h2 className="hp-subjects-heading">Môn học hỗ trợ theo khung chương trình</h2>
            <div className="hp-subjects-grid">
              {subjects.map((item, index) => (
                <div key={index} className="hp-subject-item">
                  <span className="hp-subject-icon">{item.icon}</span>
                  <div className="hp-subject-text">
                    <span className="hp-subject-name">{item.name}</span>
                    <span className="hp-subject-level">{item.level}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features Section - Asymmetric Rhythm (R-14 / R-05) */}
        <section id="features" className="hp-features">
          <div className="hp-section-inner">
            <div className="hp-features-header">
              <h2 className="hp-section-title">Chức năng trọng tâm của hệ thống</h2>
              <p className="hp-section-sub">
                Tập trung vào tính chính xác khi chấm điểm, bảo toàn dữ liệu lịch sử và trải nghiệm làm bài ổn định.
              </p>
            </div>

            <div className="hp-features-asymmetric">
              <div className="hp-feature-primary">
                <div className="hp-feature-icon">
                  <FiShield aria-hidden="true" />
                </div>
                <h3 className="hp-feature-primary-title">Tổ chức thi trực tuyến &amp; Bảo toàn lịch sử</h3>
                <p className="hp-feature-primary-desc">
                  Đề thi hỗ trợ đảo thứ tự câu hỏi và đảo đáp án độc lập cho từng học sinh nhờ chuẩn Option ID.
                  Hệ thống tự động lưu bài theo thời gian thực, đếm số lần rời tab khi làm bài và chụp bản sao
                  câu hỏi tại thời điểm nộp bài để giữ nguyên điểm số lịch sử.
                </p>
                <ul className="hp-feature-checklist">
                  <li><FiCheckCircle aria-hidden="true" /> Đảo câu hỏi và đáp án, giữ nguyên vị trí khi tải lại trang</li>
                  <li><FiCheckCircle aria-hidden="true" /> Tự động nộp bài khi hết giờ và xuất kết quả PDF</li>
                  <li><FiCheckCircle aria-hidden="true" /> Bảo toàn bài làm cũ ngay cả khi ngân hàng câu hỏi thay đổi</li>
                </ul>
              </div>

              <div className="hp-feature-secondary-list">
                {capabilities.map((feature, index) => (
                  <div key={index} className="hp-feature-row">
                    <div className="hp-feature-icon-sm">{feature.icon}</div>
                    <div>
                      <h3 className="hp-feature-title">{feature.title}</h3>
                      <p className="hp-feature-desc">{feature.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="hp-footer">
        <p>© 2026 SmartEdu. Hệ thống Dạy &amp; Học Giáo dục Phổ thông Trực tuyến.</p>
      </footer>
    </div>
  );
}

export default HomePage;
