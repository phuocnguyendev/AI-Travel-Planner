'use client';
import React from 'react';
import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import { BaseTextarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type PermissionAction = 'View' | 'Update' | 'Create' | 'Delete';

interface FormTextareaProps<T extends FieldValues> extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  control: Control<T>;
  name: Path<T>;
  permissionAction?: PermissionAction;
  label?: string;
  required?: boolean;
}

function FormTextarea<T extends FieldValues>({
  control,
  name,
  permissionAction,
  label,
  required,
  className,
  disabled,
  ...props
}: FormTextareaProps<T>) {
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
          <BaseTextarea
            {...field}
            {...props}
            value={field.value ?? ''}
            disabled={disabled || isReadOnly}
            className={cn(
              '!rounded-md',
              error && 'border-red-400 focus-visible:ring-red-400',
              className,
            )}
          />
          {error && (
            <p className="text-xs text-red-500 mt-0.5">{error.message}</p>
          )}
        </div>
      )}
    />
  );
}

export { FormTextarea as Textarea };
export default FormTextarea;
