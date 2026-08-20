import { useState, useMemo } from "react";
import {
  MapPin,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Users,
  Compass,
  Building2,
  Crosshair,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Dialog from "@/components/ui/Dialog";
import Badge from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useDbStore } from "@/stores/dbStore";
import { calculateHaversineDistanceMeters } from "@/utils/core";
import { useT } from "@/i18n/useT";
import type { AttendanceLocation, User } from "@/types/domain";

type LocationForm = {
  id?: string;
  name: string;
  code: string;
  branchId: string;
  latitude: string;
  longitude: string;
  radiusMeters: number;
  maxAccuracyMeters: number;
  isActive: boolean;
  address: string;
  description: string;
};

const emptyForm: LocationForm = {
  name: "",
  code: "",
  branchId: "",
  latitude: "13.7563",
  longitude: "100.5018",
  radiusMeters: 100,
  maxAccuracyMeters: 100,
  isActive: true,
  address: "",
  description: "",
};

export default function AttendanceLocations() {
  const t = useT();
  const db = useDbStore();
  const {
    attendanceLocations = [],
    users = [],
    createAttendanceLocation,
    updateAttendanceLocation,
    setAttendanceLocationStatus,
    deleteAttendanceLocation,
    setEmployeeLocationAssignment,
  } = db;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLoc, setEditingLoc] = useState<LocationForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [gettingCurrentGps, setGettingCurrentGps] = useState(false);

  // Test Geofence Sandbox
  const [testLat, setTestLat] = useState("13.7565");
  const [testLng, setTestLng] = useState("100.5020");
  const [testAcc, setTestAcc] = useState("15");

  // Employee Assignment Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState<string>("");
  const [selectedPrimaryLocId, setSelectedPrimaryLocId] = useState<string>("");
  const [selectedAllowedLocIds, setSelectedAllowedLocIds] = useState<string[]>([]);
  const [savingAssign, setSavingAssign] = useState(false);

  const activeCount = useMemo(
    () => attendanceLocations.filter(l => l.isActive).length,
    [attendanceLocations],
  );

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return attendanceLocations;
    return attendanceLocations.filter(
      l =>
        l.name.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        (l.address && l.address.toLowerCase().includes(q)),
    );
  }, [attendanceLocations, searchQuery]);

  // Employee assignment counts per location
  const empCountByLoc = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const u of users) {
      if (u.role !== "employee") continue;
      if (u.primaryAttendanceLocationId) {
        counts[u.primaryAttendanceLocationId] = (counts[u.primaryAttendanceLocationId] || 0) + 1;
      }
      if (Array.isArray(u.allowedAttendanceLocationIds)) {
        for (const locId of u.allowedAttendanceLocationIds) {
          if (locId !== u.primaryAttendanceLocationId) {
            counts[locId] = (counts[locId] || 0) + 1;
          }
        }
      }
    }
    return counts;
  }, [users]);

  // Live Geofence Test Evaluator
  const testResults = useMemo(() => {
    const lat = parseFloat(testLat);
    const lng = parseFloat(testLng);
    const acc = parseFloat(testAcc) || 0;
    if (isNaN(lat) || isNaN(lng)) return null;

    const list = attendanceLocations
      .filter(l => l.isActive)
      .map(loc => {
        const dist = calculateHaversineDistanceMeters(lat, lng, loc.latitude, loc.longitude);
        const inRadius = dist <= loc.radiusMeters;
        const accOk = acc <= loc.maxAccuracyMeters;
        return {
          location: loc,
          distanceMeters: Math.round(dist),
          inRadius,
          accOk,
          validMatch: inRadius && accOk,
        };
      })
      .sort((a, b) => a.distanceMeters - b.distanceMeters);

    return list;
  }, [testLat, testLng, testAcc, attendanceLocations]);

  const handleOpenCreate = () => {
    setEditingLoc({
      ...emptyForm,
      code: `LOC-0${attendanceLocations.length + 1}`,
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (loc: AttendanceLocation) => {
    setEditingLoc({
      id: loc.id,
      name: loc.name,
      code: loc.code,
      branchId: loc.branchId || "",
      latitude: String(loc.latitude),
      longitude: String(loc.longitude),
      radiusMeters: loc.radiusMeters,
      maxAccuracyMeters: loc.maxAccuracyMeters,
      isActive: loc.isActive,
      address: loc.address || "",
      description: loc.description || "",
    });
    setModalOpen(true);
  };

  const handleGetCurrentGps = () => {
    if (!navigator.geolocation) {
      alert(t("admin.locations.errNoSupport"));
      return;
    }
    setGettingCurrentGps(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setEditingLoc(prev => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
          maxAccuracyMeters: Math.max(50, Math.round(pos.coords.accuracy) * 2),
        }));
        setGettingCurrentGps(false);
      },
      err => {
        console.error("GPS error", err);
        setGettingCurrentGps(false);
        alert(t("admin.locations.errGpsFail"));
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleSaveLocation = async () => {
    const lat = parseFloat(editingLoc.latitude);
    const lng = parseFloat(editingLoc.longitude);
    if (!editingLoc.name.trim()) {
      alert(t("admin.locations.errNameRequired"));
      return;
    }
    if (isNaN(lat) || lat < -90 || lat > 90) {
      alert(t("admin.locations.errLatRange"));
      return;
    }
    if (isNaN(lng) || lng < -180 || lng > 180) {
      alert(t("admin.locations.errLngRange"));
      return;
    }

    setSaving(true);
    try {
      if (editingLoc.id) {
        await updateAttendanceLocation({
          id: editingLoc.id,
          name: editingLoc.name.trim(),
          code: editingLoc.code.trim().toUpperCase(),
          branchId: editingLoc.branchId.trim() || undefined,
          latitude: lat,
          longitude: lng,
          radiusMeters: Number(editingLoc.radiusMeters),
          maxAccuracyMeters: Number(editingLoc.maxAccuracyMeters),
          isActive: editingLoc.isActive,
          address: editingLoc.address.trim() || undefined,
          description: editingLoc.description.trim() || undefined,
        });
      } else {
        await createAttendanceLocation({
          companyId: "cthr_corp",
          name: editingLoc.name.trim(),
          code: editingLoc.code.trim().toUpperCase(),
          branchId: editingLoc.branchId.trim() || undefined,
          latitude: lat,
          longitude: lng,
          radiusMeters: Number(editingLoc.radiusMeters),
          maxAccuracyMeters: Number(editingLoc.maxAccuracyMeters),
          isActive: editingLoc.isActive,
          address: editingLoc.address.trim() || undefined,
          description: editingLoc.description.trim() || undefined,
        });
      }
      setModalOpen(false);
    } catch (err: unknown) {
      alert((err as Error)?.message || t("action.failed"));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (loc: AttendanceLocation) => {
    try {
      await setAttendanceLocationStatus(loc.id, !loc.isActive);
    } catch (err: unknown) {
      alert((err as Error)?.message || t("action.failed"));
    }
  };

  const handleDelete = async (loc: AttendanceLocation) => {
    if (!confirm(t("admin.locations.deleteConfirm", { name: loc.name }))) return;
    try {
      await deleteAttendanceLocation(loc.id);
    } catch (err: unknown) {
      alert((err as Error)?.message || t("action.failed"));
    }
  };

  const handleOpenAssignModal = (user?: User) => {
    const target = user || users.find(u => u.role === "employee");
    if (!target) return;
    setSelectedEmpId(target.id);
    setSelectedPrimaryLocId(target.primaryAttendanceLocationId || "");
    setSelectedAllowedLocIds(target.allowedAttendanceLocationIds || []);
    setAssignModalOpen(true);
  };

  const handleSaveAssignment = async () => {
    if (!selectedEmpId) return;
    setSavingAssign(true);
    try {
      await setEmployeeLocationAssignment({
        userId: selectedEmpId,
        primaryAttendanceLocationId: selectedPrimaryLocId || undefined,
        allowedAttendanceLocationIds:
          selectedAllowedLocIds.length > 0 ? selectedAllowedLocIds : undefined,
      });
      setAssignModalOpen(false);
    } catch (err: unknown) {
      alert((err as Error)?.message || t("action.failed"));
    } finally {
      setSavingAssign(false);
    }
  };

  const employees = useMemo(() => users.filter(u => u.role === "employee"), [users]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-page-title text-slate-900 dark:text-slate-100">
              {t("admin.locations.title")}
            </h1>
            <Badge tone="good">{t("admin.locations.badge")}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("admin.locations.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => handleOpenAssignModal()}
            className="gap-1.5 text-xs"
          >
            <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>{t("admin.locations.assignEmployees")}</span>
          </Button>

          <Button variant="primary" onClick={handleOpenCreate} className="gap-1.5 text-xs">
            <Plus className="h-4 w-4" />
            <span>{t("admin.locations.addLocation")}</span>
          </Button>
        </div>
      </div>

      {/* Metric Summary Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3.5 shadow-xs">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t("admin.locations.totalCount")}</div>
            <div className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {attendanceLocations.length}{" "}
              <span className="text-xs font-normal text-emerald-600 dark:text-emerald-400">{t("admin.locations.activeCount", { count: activeCount })}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3.5 shadow-xs">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">{t("admin.locations.gpsMode")}</div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t("admin.locations.gpsModeName")}
            </div>
            <div className="text-[11px] text-slate-400">{t("admin.locations.gpsModeDesc")}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3.5 shadow-xs">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 border border-purple-100 dark:border-purple-900">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">{t("admin.locations.coveredEmployees")}</div>
            <div className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {employees.length} <span className="text-xs font-normal text-slate-400">{t("admin.locations.activeEmployees")}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Location Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t("admin.locations.listTitle", { count: filteredLocations.length })}
          </h2>
          <div className="w-64">
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t("admin.locations.searchPH")}
              className="text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredLocations.map(loc => {
            const assignedCount = empCountByLoc[loc.id] || 0;
            return (
              <div
                key={loc.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xs transition hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 tabular-nums">
                          {loc.code}
                        </span>
                        <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                          {loc.name}
                        </h3>
                      </div>
                      {loc.description && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {loc.description}
                        </p>
                      )}
                    </div>

                    <Badge tone={loc.isActive ? "good" : "neutral"}>
                      {loc.isActive ? t("admin.locations.active") : t("admin.locations.inactive")}
                    </Badge>
                  </div>

                  {loc.address && (
                    <div className="mt-3 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-850 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{loc.address}</span>
                    </div>
                  )}

                  <div className="mt-3.5 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400">{t("admin.locations.coords")}</div>
                      <div className="mt-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate tabular-nums">
                        {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400">{t("admin.locations.radius")}</div>
                      <div className="mt-0.5 font-bold text-blue-600 dark:text-blue-400">
                        {loc.radiusMeters} {t("admin.locations.meters")}
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400">{t("admin.locations.maxAccuracy")}</div>
                      <div className="mt-0.5 font-bold text-amber-600 dark:text-amber-400">
                        ±{loc.maxAccuracyMeters} {t("admin.locations.meters")}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <div className="text-slate-500 flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    <span>{t("admin.locations.assignedEmployees", { count: assignedCount })}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleToggleStatus(loc)}
                      className="text-xs h-7 px-2"
                    >
                      {loc.isActive ? t("admin.locations.disable") : t("admin.locations.enable")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenEdit(loc)}
                      className="text-xs h-7 px-2 gap-1"
                    >
                      <Edit2 className="h-3 w-3" />
                      <span>{t("admin.locations.edit")}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(loc)}
                      className="text-xs h-7 px-2 text-rose-600 hover:text-rose-700 dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Geofence Simulator / Sandbox Card */}
      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Compass className="h-4 w-4 text-blue-600" />
                <span>{t("admin.locations.sandboxTitle")}</span>
              </CardTitle>
              <CardDescription className="text-xs">
                {t("admin.locations.sandboxDesc")}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-medium text-slate-500">{t("admin.locations.testLat")}</label>
              <Input
                value={testLat}
                onChange={e => setTestLat(e.target.value)}
                placeholder="13.7565"
                className="mt-1 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-500">{t("admin.locations.testLng")}</label>
              <Input
                value={testLng}
                onChange={e => setTestLng(e.target.value)}
                placeholder="100.5020"
                className="mt-1 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-500">{t("admin.locations.testAcc")}</label>
              <Input
                value={testAcc}
                onChange={e => setTestAcc(e.target.value)}
                placeholder="15"
                className="mt-1 text-xs tabular-nums"
              />
            </div>
          </div>

          {testResults && testResults.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t("admin.locations.matchResults")}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {testResults.map(res => (
                  <div
                    key={res.location.id}
                    className={`p-3 rounded-lg border text-xs space-y-1.5 transition ${
                      res.validMatch
                        ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 shadow-xs"
                        : "bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="truncate">{res.location.name}</span>
                      {res.validMatch ? (
                        <span className="text-emerald-600 flex items-center gap-0.5 text-[11px]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> {t("admin.locations.allowPunch")}
                        </span>
                      ) : (
                        <span className="text-slate-400 flex items-center gap-0.5 text-[11px]">
                          <XCircle className="h-3.5 w-3.5" /> {t("admin.locations.outOfRange")}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] flex justify-between">
                      <span>{t("admin.locations.distanceToCenter")}</span>
                      <span className="font-semibold tabular-nums">{res.distanceMeters} {t("admin.locations.meters")}</span>
                    </div>
                    <div className="text-[11px] flex justify-between">
                      <span>{t("admin.locations.allowedRadius")}</span>
                      <span className="tabular-nums">{res.location.radiusMeters} {t("admin.locations.meters")}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Dialog */}
      <Dialog
        open={modalOpen}
        title={editingLoc.id ? t("admin.locations.editLocation") : t("admin.locations.addLocation")}
        onClose={() => !saving && setModalOpen(false)}
        footer={
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" disabled={saving} onClick={() => setModalOpen(false)}>
              {t("action.cancel")}
            </Button>
            <Button variant="primary" disabled={saving} onClick={handleSaveLocation} className="gap-1.5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{t("admin.locations.saveLocation")}</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-medium text-slate-700 dark:text-slate-300">
                {t("admin.locations.locationName")} <span className="text-rose-500">*</span>
              </label>
              <Input
                value={editingLoc.name}
                onChange={e => setEditingLoc({ ...editingLoc, name: e.target.value })}
                placeholder="Bangkok HQ"
                className="mt-1 text-xs"
              />
            </div>
            <div>
              <label className="font-medium text-slate-700 dark:text-slate-300">
                {t("admin.locations.locationCode")} <span className="text-rose-500">*</span>
              </label>
              <Input
                value={editingLoc.code}
                onChange={e => setEditingLoc({ ...editingLoc, code: e.target.value.toUpperCase() })}
                placeholder="HQ-01"
                className="mt-1 text-xs uppercase tabular-nums"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-700 dark:text-slate-300">
                {t("admin.locations.gpsCoords")} <span className="text-rose-500">*</span>
              </label>
              <button
                type="button"
                onClick={handleGetCurrentGps}
                disabled={gettingCurrentGps}
                className="text-blue-600 hover:text-blue-700 dark:text-blue-400 text-[11px] font-medium flex items-center gap-1"
              >
                {gettingCurrentGps ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Crosshair className="h-3 w-3" />
                )}
                <span>{t("admin.locations.getCurrentCoords")}</span>
              </button>
            </div>
            <div className="mt-1 grid grid-cols-2 gap-3">
              <Input
                value={editingLoc.latitude}
                onChange={e => setEditingLoc({ ...editingLoc, latitude: e.target.value })}
                placeholder="-90 ~ 90"
                className="text-xs tabular-nums"
              />
              <Input
                value={editingLoc.longitude}
                onChange={e => setEditingLoc({ ...editingLoc, longitude: e.target.value })}
                placeholder="-180 ~ 180"
                className="text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-medium text-slate-700 dark:text-slate-300">
                {t("admin.locations.validRadius")}
              </label>
              <div className="mt-1 flex items-center gap-2">
                <Input
                  type="number"
                  min="50"
                  max="1000"
                  value={editingLoc.radiusMeters}
                  onChange={e =>
                    setEditingLoc({ ...editingLoc, radiusMeters: parseInt(e.target.value) || 100 })
                  }
                  className="text-xs tabular-nums"
                />
                <span className="text-slate-400 shrink-0">{t("admin.locations.meters")}</span>
              </div>
            </div>

            <div>
              <label className="font-medium text-slate-700 dark:text-slate-300">
                {t("admin.locations.maxGpsAccuracy")}
              </label>
              <div className="mt-1 flex items-center gap-2">
                <Input
                  type="number"
                  min="10"
                  max="500"
                  value={editingLoc.maxAccuracyMeters}
                  onChange={e =>
                    setEditingLoc({
                      ...editingLoc,
                      maxAccuracyMeters: parseInt(e.target.value) || 100,
                    })
                  }
                  className="text-xs tabular-nums"
                />
                <span className="text-slate-400 shrink-0">{t("admin.locations.meters")}</span>
              </div>
            </div>
          </div>

          <div>
            <label className="font-medium text-slate-700 dark:text-slate-300">{t("admin.locations.address")}</label>
            <Input
              value={editingLoc.address}
              onChange={e => setEditingLoc({ ...editingLoc, address: e.target.value })}
              placeholder="Sukhumvit Rd, Khlong Toei, Bangkok"
              className="mt-1 text-xs"
            />
          </div>

          <div>
            <label className="font-medium text-slate-700 dark:text-slate-300">{t("admin.locations.description")}</label>
            <Input
              value={editingLoc.description}
              onChange={e => setEditingLoc({ ...editingLoc, description: e.target.value })}
              placeholder="Bangkok HQ Building"
              className="mt-1 text-xs"
            />
          </div>
        </div>
      </Dialog>

      {/* Employee Location Assignment Modal */}
      <Dialog
        open={assignModalOpen}
        title={t("admin.locations.assignTitle")}
        onClose={() => !savingAssign && setAssignModalOpen(false)}
        footer={
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" disabled={savingAssign} onClick={() => setAssignModalOpen(false)}>
              {t("action.cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={savingAssign || !selectedEmpId}
              onClick={handleSaveAssignment}
              className="gap-1.5"
            >
              {savingAssign ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{t("admin.locations.saveAssignment")}</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="font-medium text-slate-700 dark:text-slate-300">{t("admin.locations.selectEmployee")}</label>
            <select
              value={selectedEmpId}
              onChange={e => {
                const uid = e.target.value;
                setSelectedEmpId(uid);
                const u = users.find(item => item.id === uid);
                if (u) {
                  setSelectedPrimaryLocId(u.primaryAttendanceLocationId || "");
                  setSelectedAllowedLocIds(u.allowedAttendanceLocationIds || []);
                }
              }}
              className="mt-1 w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
            >
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>
                  {emp.name || emp.username} ({emp.department || "General"} - {emp.title || "Staff"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-medium text-slate-700 dark:text-slate-300">
              {t("admin.locations.primaryLocation")}
            </label>
            <select
              value={selectedPrimaryLocId}
              onChange={e => setSelectedPrimaryLocId(e.target.value)}
              className="mt-1 w-full p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="">{t("admin.locations.primaryLocationDefault")}</option>
              {attendanceLocations
                .filter(l => l.isActive)
                .map(loc => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.code})
                  </option>
                ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-400">
              {t("admin.locations.primaryLocationTip")}
            </p>
          </div>

          <div>
            <label className="font-medium text-slate-700 dark:text-slate-300">
              {t("admin.locations.whitelistTitle")}
            </label>
            <div className="mt-2 space-y-2 border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-slate-50 dark:bg-slate-850">
              {attendanceLocations.map(loc => (
                <label
                  key={loc.id}
                  className="flex items-center gap-2 cursor-pointer text-xs text-slate-800 dark:text-slate-200 select-none"
                >
                  <input
                    type="checkbox"
                    checked={selectedAllowedLocIds.includes(loc.id)}
                    onChange={e => {
                      if (e.target.checked) {
                        setSelectedAllowedLocIds(prev => [...prev, loc.id]);
                      } else {
                        setSelectedAllowedLocIds(prev => prev.filter(id => id !== loc.id));
                      }
                    }}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="font-medium">{loc.name}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums">({loc.code})</span>
                  {!loc.isActive && (
                    <span className="text-[10px] text-rose-500">({t("admin.locations.inactive")})</span>
                  )}
                </label>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {t("admin.locations.whitelistTip")}
            </p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
