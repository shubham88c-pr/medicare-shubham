import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import { ToastProvider } from './components/Toast.jsx';
import './index.css';
import client from './api/client.js';
import { setClinicTimezone } from './utils/format.js';

// Learn the clinic's timezone first. If the server cannot be reached the app still starts
// and falls back to the device's date; every screen shows its own error state anyway.
async function start() {
  try { setClinicTimezone((await client.get('/meta')).data.timezone); } catch { /* fall back to device time */ }
  render();
}

function render() {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </React.StrictMode>
  );
}

start();
