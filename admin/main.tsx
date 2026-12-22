import React from 'react';
import ReactDOM from 'react-dom/client';
import './admin.css';
import { App } from './App';

/** 관리자 화면 진입점. 게임 화면의 서비스 워커와 전역 스타일을 사용하지 않는다. */
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
