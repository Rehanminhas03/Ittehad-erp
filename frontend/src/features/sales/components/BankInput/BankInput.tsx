import { useState } from 'react';
import { Input, Select } from '@/shared/components/ui';

/** The banks to choose from when a payment is recorded (a bank not listed is typed under "Other"). */
export const BANKS = [
  'ALLIED BANK LIMITED',
  'AL-Baraka Bank (Pakistan) Limited',
  'Apna Bank',
  'ASKARI BANK LIMITED',
  'BANK AL HABIB LIMITED',
  'Bank Of Azad Jammu & Kashmir',
  'BANK ALFALAH LIMITED',
  'Bank Islami Pakistan Limited',
  'Bank Of Khyber',
  'BANK OF PUNJAB',
  'Dubai Islamic Bank Pakistan Limited',
  'FAYSAL BANK LIMITED',
  'Finca Microfinance Bank Limited',
  'First Microfinance Bank-Pakistan',
  'First Women Bank Limited',
  'HABIB BANK LIMITED',
  'HABIB METROPOLITAN BANK LIMITED',
  'Industrial Development Bank',
  'J.S BANK',
  'Khushhali Bank',
  'MEEZAN BANK LIMITED',
  'MCB BANK',
  'NBP FULLERTON ASSET MANAG LTD',
  'National Bank of Pakistan',
  'NIB BANK',
  'NRSP Bank',
  'SONERI BANK LIMITED',
  'Summit Bank',
  'Samba Bank Limited',
  'STANDARD CHARTERED BANK',
  'SME BANK LIMITED',
  'Silk Bank Limited',
  'Sindh Bank',
  'UNITED BANK LIMITED',
  'Zarai Taraqiati Bank Limited',
  'Bank Makramah Limited',
  'Easypaisa Bank Limited',
  'Mobilink Microfinance Bank Limited',
  'OLP Financial Services Pakistan Limited',
  'First Habib Modaraba',
  'Punjab Provincial Cooperative Bank Limited (PPCBL)',
  'U Microfinance Bank Limited',
  'UBL Ameen Islamic Banking',
  'BAF-QRCode',
];
const OTHER = '__other__';

/** A bank chosen from the list, or typed when it is not there. The value is the bank's name as text. */
export function BankInput({ id, value, onChange, invalid }: { id: string; value: string; onChange: (value: string) => void; invalid?: boolean }) {
  const listed = BANKS.some((b) => b.toLowerCase() === value.trim().toLowerCase());
  const [typing, setTyping] = useState(false);
  const other = typing || (value.trim() !== '' && !listed);
  return (
    <div className="space-y-2">
      <Select
        id={id}
        value={other ? OTHER : (BANKS.find((b) => b.toLowerCase() === value.trim().toLowerCase()) ?? '')}
        invalid={invalid && !other}
        onChange={(e) => {
          const next = e.target.value;
          setTyping(next === OTHER);
          onChange(next === OTHER ? '' : next);
        }}
      >
        <option value="">Select bank…</option>
        {BANKS.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
        <option value={OTHER}>Other (type it)</option>
      </Select>
      {other && <Input aria-label="Bank (typed)" value={value} onChange={(e) => onChange(e.target.value)} invalid={invalid} placeholder="Type the bank's name" autoFocus={typing} />}
    </div>
  );
}
