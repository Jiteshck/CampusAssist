import React from 'react';

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
}

export const Label: React.FC<LabelProps> = ({
  children,
  className = '',
  required,
  ...props
}) => {
  return (
    <label
      className={`block text-xs font-semibold text-slate-700 tracking-tight select-none mb-1.5 ${className}`}
      {...props}
    >
      {children}
      {required && <span className="ml-1 text-red-500 font-normal">*</span>}
    </label>
  );
};
