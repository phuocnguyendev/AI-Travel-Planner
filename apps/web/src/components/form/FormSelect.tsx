'use client';
import React from 'react';
import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

type PermissionAction = 'View' | 'Update' | 'Create' | 'Delete';

export interface SelectOption {
  label: string;
  value: string;
}

interface FormSelectProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  options: SelectOption[];
  placeholder?: string;
  permissionAction?: PermissionAction;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

function FormSelect<T extends FieldValues>({
  control,
  name,
  options,
  placeholder = 'Chọn...',
  permissionAction,
  label,
  required,
  disabled,
  className,
}: FormSelectProps<T>) {
  const isReadOnly = permissionAction === 'View';

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState: { error } }) => (
        <div className="flex flex-col gap-1">
          {label && (
            <label className="mb-1 text-base font-semibold leading-6 text-slate-700">
              {label}
              {required && <span className="text-red-500 ml-0.5">*</span>}
            </label>
          )}
          <Select
            value={field.value ?? ''}
            onValueChange={field.onChange}
            disabled={disabled || isReadOnly}
          >
            <SelectTrigger className={cn(error && 'border-red-400', className)}>
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {error && (
            <p className="text-xs text-red-500 mt-0.5">{error.message}</p>
          )}
        </div>
      )}
    />
  );
}

export { FormSelect as SelectField };
export default FormSelect;
