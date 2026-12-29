sap.ui.define(
  ['sap/ui/core/mvc/ControllerExtension', 'sap/ui/core/ElementRegistry'],
  function (ControllerExtension, ElementRegistry) {
    'use strict';
    return ControllerExtension.extend('items.ext.controller.ObjectPageLifecycle', {
      // override: required for FE v4 lifecycle hooks — without this block,
      // onPageReady is treated as a plain method and never called by the
      // framework. The FE ObjectPageController only invokes extension hooks
      // that are declared inside override.
      override: {
        onPageReady: function () {
          const oView = this.base.getView();
          let oOPL = null;

          if (oView) {
            const aFound = oView.findAggregatedObjects(true, function (oCtrl) {
              return oCtrl.isA && oCtrl.isA('sap.uxap.ObjectPageLayout');
            });
            oOPL = aFound[0];
          }

          if (!oOPL) {
            // Only this app's page: a launchpad registry can also hold those of other apps.
            const aAll = ElementRegistry.filter(function (e) {
              return (
                e.isA && e.isA('sap.uxap.ObjectPageLayout') && e.getId().includes('ItemsObjectPage')
              );
            });
            oOPL = aAll[0];
          }

          if (oOPL) {
            oOPL.setPreserveHeaderStateOnScroll(true);
          }
        },
      },
    });
  },
);
