'use client';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { useCreateTrip } from '@/hooks/useTrips';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Input, Textarea, SelectField } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Navbar } from '@/components/navbar';

const REGION_OPTIONS = [
  { label: 'Miền Bắc', value: 'north' },
  { label: 'Miền Trung', value: 'central' },
  { label: 'Miền Nam', value: 'south' },
];

const schema = yup.object({
  title: yup.string().required('Vui lòng nhập tên chuyến đi').min(3, 'Tối thiểu 3 ký tự'),
  description: yup.string().optional(),
  startDate: yup.string().required('Vui lòng chọn ngày đi'),
  endDate: yup
    .string()
    .required('Vui lòng chọn ngày về')
    .test('after-start', 'Ngày về phải sau ngày đi', function (val) {
      const { startDate } = this.parent;
      if (!startDate || !val) return true;
      return new Date(val) >= new Date(startDate);
    }),
  budget: yup
    .number()
    .transform((val, orig) => (orig === '' ? undefined : val))
    .optional()
    .min(0, 'Ngân sách không hợp lệ'),
  region: yup.string().optional(),
});

type NewTripForm = yup.InferType<typeof schema>;

export default function NewTripPage() {
  const router = useRouter();
  const createTrip = useCreateTrip();

  const { control, handleSubmit } = useForm<NewTripForm>({
    resolver: yupResolver(schema),
    defaultValues: {
      title: '',
      description: '',
      startDate: '',
      endDate: '',
      budget: undefined,
      region: '',
    },
  });

  const onSubmit = async (data: NewTripForm) => {
    const trip = await createTrip.mutateAsync(data as any);
    router.push(`/trips/${trip.id}/plan`);
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50 py-12 px-6">
        <div className="max-w-2xl mx-auto">
          <Link href="/trips" className="text-slate-400 hover:text-sky-600 text-sm mb-6 flex items-center gap-1 transition">
            ← Quay lại
          </Link>

          <div className="bg-white rounded-2xl shadow-sm p-8">
            <h1 className="text-2xl font-bold text-slate-800 mb-1">Tạo chuyến đi mới</h1>
            <p className="text-slate-400 mb-8">Điền thông tin, AI sẽ giúp bạn lên lịch trình</p>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div className="flex flex-col">
                <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
                  Tên chuyến đi <span className="text-red-500">*</span>
                </label>
                <Input
                  control={control}
                  name="title"
                  placeholder="VD: Khám phá Đà Lạt 4 ngày"
                  permissionAction="Create"
                />
              </div>

              <div className="flex flex-col">
                <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
                  Khu vực
                </label>
                <SelectField
                  control={control}
                  name="region"
                  options={REGION_OPTIONS}
                  placeholder="Chọn khu vực..."
                  permissionAction="Create"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col">
                  <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
                    Ngày đi <span className="text-red-500">*</span>
                  </label>
                  <Input
                    control={control}
                    name="startDate"
                    type="date"
                    permissionAction="Create"
                  />
                </div>
                <div className="flex flex-col">
                  <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
                    Ngày về <span className="text-red-500">*</span>
                  </label>
                  <Input
                    control={control}
                    name="endDate"
                    type="date"
                    permissionAction="Create"
                  />
                </div>
              </div>

              <div className="flex flex-col">
                <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
                  Ngân sách (VNĐ)
                </label>
                <Input
                  control={control}
                  name="budget"
                  type="number"
                  placeholder="VD: 5000000"
                  permissionAction="Create"
                />
              </div>

              <div className="flex flex-col">
                <label className="mb-2 text-base font-semibold leading-6 text-slate-700">
                  Mô tả
                </label>
                <Textarea
                  control={control}
                  name="description"
                  placeholder="Mục tiêu chuyến đi, ai cùng đi..."
                  rows={3}
                  permissionAction="Create"
                />
              </div>

              <Button
                type="submit"
                loading={createTrip.isPending}
                className="w-full !py-3 !h-auto !rounded-xl mt-2"
              >
                Tạo và lên kế hoạch với AI →
              </Button>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
