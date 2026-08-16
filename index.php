<?php
/**
 * Heroku's PHP buildpack needs a PHP entry point at the document root.
 * Everything on this site is static, so this only exists to answer "/" if
 * Apache ever falls through to index.php instead of index.html. The
 * DirectoryIndex in .htaccess normally serves index.html directly and this
 * file is never executed.
 */
header('Content-Type: text/html; charset=utf-8');
readfile(__DIR__ . '/index.html');
