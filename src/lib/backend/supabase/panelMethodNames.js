// 519: los métodos de `db` que solo usa el panel (o una página con enlace privado) y que por eso NO van en el paquete del sitio
// público: se bajan la primera vez que alguien llama a uno (ver supabaseBackend.js). La lista hace falta porque `db.método` tiene
// que existir desde el principio, antes de bajar su código. panelMethods.test.js revisa que esté completa y al día: si agregas un
// método a uno de estos módulos, agrégalo aquí también.
export const PANEL_MODULES = ["admin.js", "clients.js", "documents.js", "prospects.js", "sales.js", "operations.js", "construccion.js", "sharedOperations.js"];

export const PANEL_METHOD_NAMES = [
  "getPropertyTrashNotes", "setPropertyTrashNote", "getPropertyPublications", "addPropertyPublication", "deletePropertyPublication",
  "getPropertyEdits", "getDevelopmentPriceLog", "logDataExport", "uploadProblemScreenshot", "getProblemScreenshotUrl",
  "setReportSend",
  "getReportSends",
  "getProspectAdvisorHistory",
  // admin.js
  "getJobRuns", "getRetentionSummary", "arcoSearch", "arcoCancel", "getArcoRequests", "arcoRegister", "arcoResolve", "getLastSignIns", "getDataRetention", "setDataRetention", "getAuditLog",
  "getRoles", "addRole", "updateRole", "deleteRole", "getAccess", "getMyAccess", "addAccess", "inviteUser", "updateAccess",
  "deleteAccess", "signIn", "requestPasswordReset", "updatePassword", "getMfaStatus", "enrollMfa", "verifyMfa", "removeMfa",
  "touchDevice", "listDevices", "signOutOtherDevices", "reportClientError", "reportUserProblem", "getClientErrors",
  "setClientErrorStatus", "deleteClientError", "signOut", "getCurrentSession", "savePushSubscription", "deletePushSubscription",
  "getNotificationPrefs", "saveNotificationPrefs",
  // clients.js
  "getClients", "getClientById", "addClient", "updateClient", "getClientPortalPassword", "deleteClient", "trashClient", "restoreClient", "trashClientDocument", "restoreClientDocument",
  "getTrashedClientDocuments", "deleteTrashedClientDocument", "getClientDocumentDates", "getClientDocuments", "getClientDocumentUrl",
  "addClientDocument", "deleteClientDocument", "getClientLink", "getAllClientLinks", "linkClients", "unlinkClients",
  "getClientPortalToken", "getClientFileShares", "createClientFileShare", "revokeClientFileShare", "openClientFileShare", "saveClientPortalToken", "revokeClientPortalToken", "getClientIntakeLinks", "createClientIntakeLink",
  "revokeClientIntakeLink", "markClientIntakesSeen", "getClientIntakeStatus", "submitClientIntake", "getClientTramite",
  "saveClientTramite", "reviewClientDocument", "getPortalStatus", "registerPortalConsent", "confirmPortalDocument",
  "uploadPortalDocument", "getPerfilamientosVendedor", "getPerfilamientoVendedorById", "addPerfilamientoVendedor",
  "updatePerfilamientoVendedor", "deletePerfilamientoVendedor", "getPerfilamientosComprador", "getPerfilamientoCompradorById",
  "addPerfilamientoComprador", "updatePerfilamientoComprador", "deletePerfilamientoComprador",
  // documents.js
  "getDocumentTemplates", "createDocumentTemplate", "updateDocumentTemplate", "deleteDocumentTemplate", "getSigningRequests",
  "getSigningRequestFull", "createSigningRequest", "regenerateSigningCode", "updateSigningRequest", "deleteSigningRequest",
  "signingInfo", "signingOpen", "signingSubmit", "getSolicitudesAvaluo", "getSolicitudAvaluoById", "addSolicitudAvaluo",
  "updateSolicitudAvaluo", "deleteSolicitudAvaluo", "getSolicitudesCredito", "getSolicitudCreditoById", "addSolicitudCredito",
  "updateSolicitudCredito", "deleteSolicitudCredito",
  // prospects.js
  "mergeProspects", "getProspects", "getPromotedMessageIds", "createSelection", "getSelections", "revokeSelection",
  "reactToSelection", "trackPropertyEvent", "openSelection", "subscribeAlert", "unsubscribeAlert", "describeAlert", "pauseAlert", "getAlerts", "setAlertActive",
  "deleteAlert", "getProspectStageHistory", "getProspectById", "findContactDuplicates", "addProspect", "addProspects",
  "updateProspect", "deleteProspect", "getProspectContacts", "getProspectContactLog", "countProspectContactsSince",
  "getTeamLeaderboard", "getAdvisorGoals", "getAllAdvisorGoals", "saveAdvisorGoals", "logProspectContact",
  // sales.js
  "getLiquidacionByProperty", "getLiquidacionHistory", "setVentaLeaseEnd", "addLiquidacion", "updateLiquidacion", "getLiquidaciones", "setPropertyStatus", "getPropertyOffers",
  "getOpenOffers", "addPropertyOffer", "setPropertyOfferStatus", "deletePropertyOffer", "getPropertyHolds", "addPropertyHold",
  "setPropertyHoldStatus", "getDevelopmentHolds", "addDevelopmentHold", "setDevelopmentHoldStatus", "getPropertyContracts", "setPropertyContract", "deletePropertyContract", "getCommissions",
  "saveCommission", "setCommissionPaid", "deleteCommission", "getVentas", "saveVenta", "deleteVenta",
  // operations.js
  "getRemodelProjects", "getRemodelProjectById", "getRemodelProjectByProperty", "addRemodelProject", "updateRemodelProject",
  "deleteRemodelProject", "getRemodelProgress", "addRemodelProgress", "getRemodelShareLinks", "createRemodelShareLink",
  "revokeRemodelShareLink", "getPublicRemodelProgress", "deleteRemodelProgress", "getMaterialsCatalog",
  "getMaterialCatalogItemById", "addMaterialCatalogItem", "updateMaterialCatalogItem", "getMaterialPriceHistory",
  "deleteMaterialCatalogItem", "getLaborCatalog", "addLaborCatalogItem", "updateLaborPrice", "deleteLaborCatalogItem",
  "getPropertyLog", "getExpenses", "addPropertyLogEntry", "updatePropertyLogEntry", "deletePropertyLogEntry", "getPropertyBudget",
  "savePropertyBudget", "getInspections", "getInspectionById", "addInspection", "updateInspection", "deleteInspection",
  "getExpenseConcepts", "saveExpenseConcept", "addExpenseConcepts", "deleteExpenseConcept", "getExpenseConceptHistory", "getExpenseReports",
  "saveExpenseReport", "deleteExpenseReport", "updateExpenseReport", "getValuationEstimates", "addValuationEstimate",
  "deleteValuationEstimate", "requestMarketComps", "requestSketchToPlan", "requestAdCopy", "getMarketSnapshots",
  "deleteMarketSnapshot", "getSecretariaLog", "addSecretariaLog", "updateSecretariaLog", "deleteSecretariaLog",
  // construccion.js
  "applyConstruccionToProperty", "getConstruccionProyectos", "getConstruccionProyecto", "addConstruccionProyecto",
  "pushConstruccionProyecto", "deleteConstruccionProyecto", "getConstruccionCatalogo", "pushConstruccionCatalogo",
  "getConstruccionFotos", "addConstruccionFoto", "updateConstruccionFotoNota", "deleteConstruccionFoto",
  "deleteConstruccionFotosDeHabitacion", "getConstruccionFondos", "upsertConstruccionFondo", "updateConstruccionFondo",
  "deleteConstruccionFondo",
  // sharedOperations.js
  "getSharedOperations", "addSharedOperation", "updateSharedOperation", "deleteSharedOperation",
];
