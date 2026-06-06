'use client';
import React from 'react';
import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import { BaseInput } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type PermissionAction = 'View' | 'Update' | 'Create' | 'Delete';

interface FormInputProps<T extends FieldValues> extends React.InputHTMLAttributes<HTMLInputElement> {
  control: Control<T>;
  name: Path<T>;
  permissionAction?: PermissionAction;
  label?: string;
  required?: boolean;
  maxLength?: number;
}

function FormInput<T extends FieldValues>({
  control,
  name,
  permissionAction,
  label,
  required,
  className,
  disabled,
  ...props
}: FormInputProps<T>) {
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
          <BaseInput
            {...field}
            {...props}
            value={field.value ?? ''}
            disabled={disabled || isReadOnly}
            className={cn(
              '!rounded-md !py-2',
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

// Named export matching the format: <Input control={control} name="..." />
export { FormInput as Input };
export default FormInput;
