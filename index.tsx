
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import AuthGate from './auth/AuthGate';
import { TextGate } from './ui/TextGate';
import { CpLogoDefs } from './components/CpLogo';
import './index.css';

// 루트 엘리먼트 없으면 마운트 중단
const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
// 화면 글자는 서버가 준다: 문구를 받은 뒤(TextGate) AuthGate 통과(로그인 + 저장 데이터 로드 완료) 후에만 App 렌더링
root.render(
  <React.StrictMode>
    <CpLogoDefs />
    <TextGate>
      <AuthGate>
        <App />
      </AuthGate>
    </TextGate>
  </React.StrictMode>
);
