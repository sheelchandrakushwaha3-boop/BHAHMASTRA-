import React from 'react';
import type { ExploreModuleId } from '../types/market';

export const ExploreTileIcon: React.FC<{ id: ExploreModuleId }> = ({ id }) => {
  switch (id) {
    case 'indices':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <path d="M10 30V15l-3 3v12h3z" fill="#1D6CE0" />
          <path d="M18 30V9l-4 4v17h4z" fill="#155EEF" />
          <path d="M27 30V13l-4 4v13h4z" fill="#2563EB" />
          <path d="M10 15l4-5 4 5M18 9l4-5 4 5M27 13l4-4 3 4" fill="none" stroke="#1E40AF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="17" cy="24" r="6" fill="#F59E0B" />
          <text x="17" y="27" textAnchor="middle" fontSize="8" fontWeight="700" fill="#78350F">₹</text>
        </svg>
      );
    case 'investment_cases':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <path d="M8 18h24l-3 14H11L8 18z" fill="#2563EB" />
          <path d="M13 18l5-8m9 8l-5-8" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="14" y="13" width="5" height="6" rx="1" fill="#FBBF24" />
          <rect x="21" y="11" width="5" height="8" rx="1" fill="#60A5FA" />
          <path d="M15 22v6m5-6v6m5-6v6" stroke="#BFDBFE" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'trending_stocks':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <rect x="9" y="23" width="5" height="9" rx="1" fill="#3B82F6" />
          <rect x="17" y="18" width="5" height="14" rx="1" fill="#1D4ED8" />
          <rect x="25" y="13" width="5" height="19" rx="1" fill="#1E40AF" />
          <path d="M9 17l7-5 5 3 9-7" fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M25 8h5v5" fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'news_updates':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <rect x="7" y="10" width="24" height="20" rx="3" fill="#2563EB" />
          <rect x="11" y="14" width="10" height="5" rx="1" fill="#93C5FD" />
          <path d="M11 23h16M11 26.5h12" stroke="#DBEAFE" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M31 14v13a3 3 0 01-3 3" stroke="#1E3A8A" strokeWidth="2" fill="none" />
        </svg>
      );
    case 'results':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <rect x="9" y="8" width="20" height="24" rx="2.5" fill="#1D4ED8" />
          <rect x="13" y="18" width="3" height="9" fill="#93C5FD" />
          <rect x="18" y="14" width="3" height="13" fill="#FBBF24" />
          <rect x="23" y="20" width="3" height="7" fill="#60A5FA" />
          <circle cx="29" cy="27" r="5.5" fill="#F59E0B" />
          <path d="M27 27l1.5 1.5L31 25" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'deals':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <path d="M7 19l7-6 6 5 6-5 7 6-5 6-8-4-8 4-5-6z" fill="#F59E0B" />
          <path d="M13 22l5 4 5-4 4 3" fill="none" stroke="#1D4ED8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="5" y="15" width="4" height="9" rx="1" fill="#2563EB" />
          <rect x="31" y="15" width="4" height="9" rx="1" fill="#1E40AF" />
        </svg>
      );
    case 'fii_dii':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <path d="M8 15l12-7 12 7H8z" fill="#1E40AF" />
          <rect x="10" y="16" width="4" height="12" fill="#3B82F6" />
          <rect x="18" y="16" width="4" height="12" fill="#2563EB" />
          <rect x="26" y="16" width="4" height="12" fill="#3B82F6" />
          <rect x="7" y="28" width="26" height="3.5" rx="1" fill="#1E3A8A" />
        </svg>
      );
    case 'sectors':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <circle cx="19" cy="21" r="10.5" fill="#2563EB" />
          <path d="M19 21V10.5A10.5 10.5 0 0129.5 21H19z" fill="#FBBF24" />
          <path d="M19 21h10.5a10.5 10.5 0 01-6.5 9.7L19 21z" fill="#93C5FD" />
        </svg>
      );
    case 'insights':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <path d="M20 7a9 9 0 00-5.5 16.1c.9.7 1.5 1.7 1.5 2.9h8c0-1.2.6-2.2 1.5-2.9A9 9 0 0020 7z" fill="#FBBF24" />
          <rect x="16" y="27" width="8" height="4" rx="1.5" fill="#1D4ED8" />
          <path d="M17 18v3m3-5v5m3-3v3" stroke="#1E3A8A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'ipo':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <path d="M14 31V9" stroke="#1E3A8A" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M14 10h13l-2.5 4.5L27 19H14V10z" fill="#2563EB" />
          <ellipse cx="14" cy="31" rx="6" ry="2.2" fill="#3B82F6" />
          <rect x="24" y="25" width="3" height="6" rx="0.8" fill="#F59E0B" />
          <rect x="28.5" y="22" width="3" height="9" rx="0.8" fill="#FBBF24" />
        </svg>
      );
    case 'investors':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <circle cx="16" cy="14" r="4.5" fill="#1D4ED8" />
          <path d="M8 29c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5" fill="#2563EB" />
          <circle cx="26" cy="15.5" r="3.8" fill="#F59E0B" />
          <path d="M23 29c.3-3.5 2.7-6 6-6 3.1 0 5.4 2.4 5.4 6" fill="#FBBF24" />
        </svg>
      );
    case 'sme_zone':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
          <path d="M7 15l3-6h20l3 6H7z" fill="#F59E0B" />
          <rect x="9" y="15" width="22" height="16" rx="1.5" fill="#2563EB" />
          <rect x="13" y="21" width="6" height="10" rx="1" fill="#DBEAFE" />
          <rect x="21" y="19" width="6" height="5" rx="1" fill="#93C5FD" />
        </svg>
      );
  }
};
