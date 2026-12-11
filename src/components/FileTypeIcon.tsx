import {FileSpreadsheet, FileText, Image as ImageIcon} from 'lucide-react';
import React from 'react';
import type {FileFormat} from '../types/storage';

interface FileTypeIconProps {
  format: FileFormat;
  size?: 'sm' | 'md' | 'lg';
}

const FORMAT_STYLES: Record<
  FileFormat,
  {bg: string; text: string; border: string; label: string}
> = {
  PDF: {
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
    label: 'PDF',
  },
  DOCX: {
    bg: 'bg-[#DBEAFE]',
    text: 'text-[#1D4ED8]',
    border: 'border-blue-200',
    label: 'DOCX',
  },
  XLSX: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    label: 'XLSX',
  },
  JPG: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    label: 'JPG',
  },
};

export const FileTypeIcon: React.FC<FileTypeIconProps> = ({format, size = 'md'}) => {
  const style = FORMAT_STYLES[format] || FORMAT_STYLES.PDF;
  const boxDim =
    size === 'sm' ? 'w-8 h-8 rounded-md' : size === 'lg' ? 'w-11 h-11 rounded-lg' : 'w-9 h-9 rounded-lg';
  const iconDim = size === 'sm' ? 16 : size === 'lg' ? 22 : 18;

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 border ${boxDim} ${style.bg} ${style.text} ${style.border}`}
      title={`${style.label} Document`}
    >
      {format === 'XLSX' ? (
        <FileSpreadsheet size={iconDim} strokeWidth={1.8} />
      ) : format === 'JPG' ? (
        <ImageIcon size={iconDim} strokeWidth={1.8} />
      ) : (
        <FileText size={iconDim} strokeWidth={1.8} />
      )}
    </div>
  );
};
