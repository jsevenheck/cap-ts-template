// Landing page support, independent of any business service. Auth in annotations/CoreServiceAuth.cds.
@impl: './handler/CoreService'
service CoreService {

  // The caller's own roles, consumed by app/router/launcher.js to show/hide tiles.
  function userContext() returns {
    roles : array of String;
  };

}
