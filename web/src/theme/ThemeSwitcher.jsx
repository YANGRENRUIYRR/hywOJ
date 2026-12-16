import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from './ThemeContext.jsx';

const MODES = [
  { value: 'auto', label: '跟随系统', icon: 'fa-solid fa-circle-half-stroke' },
  { value: 'light', label: '浅色', icon: 'fa-solid fa-sun' },
  { value: 'dark', label: '深色', icon: 'fa-solid fa-moon' },
];

export default function ThemeSwitcher() {
  const { preset, mode, scheme, radius, quoteKind, setPreset, setMode, setRadius, setQuoteKind, presets } = useTheme();
  const [open, setOpen] = useState(false);
  const previewScheme = scheme;
  // 顶栏只露图标，当前配色 / 显示模式通过 title 与弹层里的选中态呈现。
  const presetLabel = presets?.[preset]?.meta?.label || '默认';
  const modeLabel = (MODES.find(m => m.value === mode) || MODES[0]).label;

  return (
    <>
      <button className="tb-btn theme-trigger" onClick={() => setOpen(true)}
        title={`界面主题（当前：${presetLabel} · ${modeLabel}）`} aria-label={`界面主题，当前 ${presetLabel} · ${modeLabel}`}>
        <i className="fa-solid fa-palette" />
      </button>
      {/* 顶栏带 backdrop-filter 会拦截内部 fixed 元素定位，弹窗需 Portal 到 body */}
      {open && createPortal(
        <div className="modal-mask" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="modal theme-modal">
            <div className="card-head">
              <h3><i className="fa-solid fa-palette" style={{ marginRight: 8 }} />界面主题</h3>
              <button className="btn ghost" onClick={() => setOpen(false)} aria-label="关闭"><i className="fa-solid fa-xmark" /></button>
            </div>

            <div className="theme-section-title">配色方案</div>
            <div className="theme-preset-grid">
              {Object.values(presets).map((p) => {
                const v = p[previewScheme];
                const active = p.meta.name === preset;
                return (
                  <button key={p.meta.name} className={`theme-preset-card${active ? ' active' : ''}`} onClick={() => setPreset(p.meta.name)}>
                    <span className="theme-preset-swatches">
                      <i style={{ background: v.primaryColor }} />
                      <i style={{ background: v.cardColor }} />
                      <i style={{ background: v.bodyColor }} />
                      <i style={{ background: v.successColor }} />
                    </span>
                    <span className="theme-preset-name">{p.meta.label}</span>
                    <span className="theme-preset-tag">{p.meta.tag}</span>
                    <span className="theme-preset-desc">{p.meta.description}</span>
                    {active && <i className="fa-solid fa-circle-check theme-preset-check" />}
                  </button>
                );
              })}
            </div>

            <div className="theme-section-title">显示模式</div>
            <div className="theme-mode-row">
              {MODES.map((m) => (
                <button key={m.value} className={`theme-mode-btn${mode === m.value ? ' active' : ''}`} onClick={() => setMode(m.value)}>
                  <i className={m.icon} /> {m.label}
                </button>
              ))}
            </div>

            <div className="theme-section-title">组件圆角</div>
            <div className="theme-mode-row">
              <button className={`theme-mode-btn${radius ? ' active' : ''}`} onClick={() => setRadius(true)}>
                <i className="fa-solid fa-circle" /> 启用圆角
              </button>
              <button className={`theme-mode-btn${!radius ? ' active' : ''}`} onClick={() => setRadius(false)}>
                <i className="fa-regular fa-square" /> 直角
              </button>
            </div>

            <div className="theme-section-title">名人名言偏好</div>
            <div className="theme-mode-row">
              <button className={`theme-mode-btn${quoteKind === 'saying' ? ' active' : ''}`} onClick={() => setQuoteKind('saying')}>
                <i className="fa-solid fa-quote-left" /> 金句
              </button>
              <button className={`theme-mode-btn${quoteKind === 'meme' ? ' active' : ''}`} onClick={() => setQuoteKind('meme')}>
                <i className="fa-solid fa-face-grin-tears" /> 梗
              </button>
            </div>
            <p className="muted theme-note">主题偏好会保存在本机浏览器中，下次访问自动生效。</p>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
