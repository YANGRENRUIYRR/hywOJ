import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import '@fortawesome/fontawesome-free/css/all.min.css';
import './styles/main.css';
import './styles/theme.css';
import 'katex/dist/katex.min.css';
import { installClickThrottle } from './throttle.js';

installClickThrottle();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
